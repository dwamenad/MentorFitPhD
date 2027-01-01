import {programFor} from './program-evidence.js';
import { conflictsWithDiscipline } from './discipline.js';
import type { Professor, Publication, StudentProfile } from '../types.js';
import { reviewed, reviews, memorial, validDirectory, verifiedFaculty, lastPublicationYear } from './appointments.js';
import { equivalentTopics, subtopics, relatedTopics } from './topic-concepts.js';
import { searchFocus } from './search-focus.js';
import { terms } from './research-intent.js';

// A concept can be expressed by any one of its contiguous phrases.
export const concepts = [
  ['gambling','gambling disorder','wagering','sports betting','problem gambling','pathological gambling'],
  ['decision neuroscience','neuroeconomics','neuroscience of decision making','value based decision making','neural mechanisms of economic choice','neural valuation'],
  ['climate change','global warming'], ['photovoltaics','solar cells','photovoltaic cells'],
  ['natural language processing','computational linguistics'], ['computer vision','machine vision'],
  ['cancer immunotherapy','tumor immunotherapy','tumour immunotherapy'],
  ['ancient dna','paleogenomics','palaeogenomics'], ['urban planning','city planning'],
  ['computational psychiatry','computational psychopathology'],
  ['drug targets','therapeutic targets'], ['receptor binding','ligand binding'],
  ['graph neural networks','graph neural network','graph convolutional networks'],
  ['labor economics','labour economics'], ['minimum wage','minimum wages','wage floors'],
  ['reading instruction','literacy instruction'], ['reading comprehension','text comprehension'],
  ['reinforcement learning','reward based learning'], ['risk taking','risky choice','risky decisions'],

];
const broad = new Set('fmri eeg neuroimaging what which does can who why could might people affect impact influence role use via based behavior behavioural behavioral behaviour change health science sciences psychology neuroscience research understanding work interested effect human brain students examine explore'.split(' '));
const tokens = (s:string) => terms(s).filter(t=>!broad.has(t));
const normalize = (s:string) => ' '+s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()+' ';
const has = (s:string,phrase:string) => s.includes(' '+phrase+' ');

// Keep education research discoverable without treating teaching a subject
// as direct evidence of research specializing in that subject.
export function teachingTitle(title:string,topic:string){
  return !/\b(educat\w*|teach\w*|students?|classroom|pedagog\w*|curricul\w*|instruction\w*)\b/i.test(topic) &&
    /\b(teaching (?:introductory |undergraduate )?|engaging students in |classroom activities|course design|laboratory course|education research|activation barriers to success in |curriculum development)\b/i.test(title);
}

export function relevance(profile:StudentProfile, paper:Pick<Publication,'title'|'keywords'|'abstract'|'year'>, year=new Date().getFullYear()) {
  if (profile.browseOnly || !profile.researchInterests.trim()) return {score:0,shared:[] as string[]};
  const priority=normalize(profile.primaryTopic || '').trim();
  const question = normalize(priority+' '+profile.researchInterests);
  const tags = (profile.interestTags ?? []).map(normalize);
  const focus = tokens(question);
  const requested = focus.length ? focus : tokens(tags.join(' '));
  const text = [paper.title, paper.abstract || '', ...paper.keywords].map(normalize);
  // A task name alone does not establish a substantive gambling interest.
  if (has(question,'gambling') && !has(question,'gambling task') && !has(question,'igt')
      && text.some(t=>has(t,'gambling task') || has(t,'igt'))) {
    const substantive = text.slice(0,2).join(' ').replace(/\b(?:iowa |cambridge )?gambling tasks?\b/g,' ');
    if (!/\b(gambling|wagering|betting|gamblers?)\b/.test(substantive)) return {score:0,shared:[]};
  }
  if (conflictsWithDiscipline(question,profile.field ?? '',text.join(' '))) return {score:0,shared:[]};
  const found = (phrase:string) => text.some(s=>has(s,phrase));
  const direct = requested.filter(found);
  const position=(group:string[])=>Math.min(...group.map(t=>has(question,t)?question.indexOf(' '+t+' '):Infinity));
  const groups = concepts.filter(group=>Number.isFinite(position(group))).sort((a,b)=>position(a)-position(b));
  const related = groups.flatMap(group=>group.filter(found).slice(0,1));
  const phrases = requested.slice(1).map((t,i)=>requested[i]+' '+t).filter(p=>has(question,p) && found(p));
  const focusPhrase=normalize(searchFocus(priority || profile.researchInterests).topic).trim();
  const variants=equivalentTopics(focusPhrase);
  const child=variants.flatMap(t=>[...subtopics(t),...(t!==focusPhrase?[t]:[])]).find(found);
  if(child)related.push(child);
  if(found(focusPhrase) && focusPhrase && !focus.length)related.push(focusPhrase);
  const adjacent=variants.flatMap(relatedTopics).find(found);
  if(adjacent && !related.length && !found(focusPhrase)){
    const age=paper.year?year-paper.year:Infinity;
    return {score:age>10?18:age>5?30:42,shared:[adjacent]};
  }
  if (priority && !child && !found(priority) && !concepts.some(group=>group.includes(priority) && group.some(found))) return {score:0,shared:[]};
  if (priority && found(priority) && tokens(priority).length) related.push(priority);
  const evidence = [...new Set([...related,...phrases,...direct])];
  const shared = evidence.filter(term=>!evidence.some(other=>other!==term && has(' '+other+' ',term)));
  if (!shared.length) return {score:0,shared};
  const coverage = direct.length / Math.max(1,requested.length);
  const semantic = Math.min(1,related.length / Math.max(1,groups.length));
  let score = Math.max(coverage * 90,semantic * 86,phrases.length ? 65 : 0);
  if (groups.length && !related.length) score = Math.min(35,score);
  if (groups.length && !priority && !child) {
    // A full title can interleave two requested concepts, e.g. reading comprehension instruction.
    const titleCoverage=requested.length>=2 && requested.every(term=>has(text[0],term));
    score=groups[0].some(found) || titleCoverage ? Math.max(74,score) : Math.min(score,32);
  }
  if (evidence.some(term=>has(text[0],term))) score+=6;
  if (tags.some(tag=>tokens(tag).length && found(tag.trim()))) score+=4;
  if(teachingTitle(paper.title,question))score=Math.min(score,42);
  const age = paper.year ? year-paper.year : Infinity;
  return {score:Math.round(Math.min(100,score)*(age>10 ? .45 : age>5 ? .75 : 1)),shared};
}

export function doctoral(p:Professor) {
  const row=p.directory;
  if (!row || !validDirectory(p)) return false;
  const indexed=reviews.find(r=>r.institution===row.institution && r.name===row.name);
  return Boolean(row.confirmed && programFor(row) && (!indexed || indexed.doctoral));
}

export function alignmentLabel(match:import('../types.js').MatchResult, p:Professor) {
  if (memorial(p) || match.assessment?.unassessed || !p.publications.length) return 'Unknown';
  if (match.subscores.topic<55 || match.assessment?.recentDirect===0 || reviewed(p)?.emeritus) return 'Weak match';
  return match.assessment?.sustained && verifiedFaculty(p) ? 'Repeated publication evidence' : 'Related publication evidence';
}

export function resultGroup(match:import('../types.js').MatchResult, p:Professor) {
  const year=lastPublicationYear(p);
  const verified=verifiedFaculty(p);
  if (verified && p.directory?.connection==='topic' && !reviewed(p)?.emeritus &&
      (!match.assessment?.recentDirect || match.subscores.topic<55)) return 1;
  if (p.directory?.grant && p.directory.connection==='topic' && !memorial(p)) return 1;
  if (match.assessment?.unassessed) return 1;
  if (p.candidateEvidence==='semantic' || p.candidateEvidence==='topic' || p.candidateEvidence==='related') return 1;
  if (p.profileOrigin==='discovery' && (reviewed(p)?.emeritus || match.assessment?.recentDirect===0 || match.subscores.topic<55 || !p.publications.length ||
      (!verified && year && year<new Date().getFullYear()-1))) return 2;
  return verified && match.assessment?.sustained && match.subscores.topic>=55 ? 0 : 1;
}
