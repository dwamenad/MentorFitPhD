import type { Professor, Publication, StudentProfile } from '../types.js';
import { fresh, reviews, reviewed } from './appointments.js';
import { terms } from './research-intent.js';

// A concept can be expressed by any one of its contiguous phrases.
const concepts = [
  ['gambling','gambling disorder','wagering','sports betting','problem gambling','pathological gambling'],
  ['decision neuroscience','neuroeconomics','neuroscience of decision making'],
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

export function relevance(profile:StudentProfile, paper:Pick<Publication,'title'|'keywords'|'abstract'|'year'>, year=new Date().getFullYear()) {
  const priority=normalize(profile.primaryTopic || '').trim();
  const question = normalize(priority+' '+profile.researchInterests);
  const tags = (profile.interestTags ?? []).map(normalize);
  const focus = tokens(question);
  const requested = focus.length ? focus : tokens(tags.join(' '));
  const text = [paper.title, paper.abstract || '', ...paper.keywords].map(normalize);
  const found = (phrase:string) => text.some(s=>has(s,phrase));
  const direct = requested.filter(found);
  const position=(group:string[])=>Math.min(...group.map(t=>has(question,t)?question.indexOf(' '+t+' '):Infinity));
  const groups = concepts.filter(group=>Number.isFinite(position(group))).sort((a,b)=>position(a)-position(b));
  const related = groups.flatMap(group=>group.filter(found).slice(0,1));
  const phrases = requested.slice(1).map((t,i)=>requested[i]+' '+t).filter(p=>has(question,p) && found(p));
  if (priority && !found(priority) && !concepts.some(group=>group.includes(priority) && group.some(found))) return {score:0,shared:[]};
  if (priority && found(priority) && tokens(priority).length) related.push(priority);
  const shared = [...new Set([...related,...phrases,...direct])];
  if (!shared.length) return {score:0,shared};
  const coverage = direct.length / Math.max(1,requested.length);
  const semantic = Math.min(1,related.length / Math.max(1,groups.length));
  let score = Math.max(coverage * 90,semantic * 86,phrases.length ? 65 : 0);
  if (groups.length && !related.length) score = Math.min(35,score);
  if (groups.length && !priority) score=groups[0].some(found)?Math.max(74,score):Math.min(score,32);
  if (shared.some(term=>has(text[0],term))) score+=6;
  if (tags.some(tag=>tokens(tag).length && found(tag.trim()))) score+=4;
  const age = paper.year ? year-paper.year : Infinity;
  return {score:Math.round(Math.min(100,score)*(age>10 ? .45 : age>5 ? .75 : 1)),shared};
}

export function doctoral(p:Professor) {
  const row=p.directory;
  const key=(s:string)=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  if (!row || key(row.institution)!==key(p.institution) || key(row.name)!==key(p.fullName) ||
      (p.countryCode && row.country!==p.countryCode) || !fresh(row.checked)) return false;
  const indexed=reviews.find(r=>r.institution===row.institution && r.name===row.name);
  if (indexed && (!indexed.doctoral || (p.identityResolution?.identifiers.openAlexId && !reviewed(p)))) return false;
  return Boolean(row.confirmed && !row.grant && !p.claims?.some(c=>c.conflict) &&
    !p.identityResolution?.possibleDuplicateIds.length &&
    (!row.expiry || Date.now()<Date.parse(row.expiry)));
}
