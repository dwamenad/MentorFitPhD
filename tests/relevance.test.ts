import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeMatch } from '../src/lib/mentor-engine';
import { buildDecisionBrief } from '../src/lib/decision-brief';
import { draft } from '../src/lib/applications';
import { doctoral, alignmentLabel } from '../src/lib/relevance';
import { directoryMatch, supervisors } from '../server/faculty/supervisors';
import { RANKING_EVALUATION_FIXTURES } from './fixtures/ranking-evaluation';

const {profile,professors:{strong}}=RANKING_EVALUATION_FIXTURES[0];
const year=new Date().getFullYear();
const paper=(title:string)=>({...strong.publications[0],title,id:'https://openalex.org/W123',year,methods:['fMRI'],abstract:'',keywords:[]});
const cases=[
  ['Gambling and decision neuroscience','Reward processing during sports betting','Neuroimaging in epilepsy'],
  ['Computational psychiatry','Computational psychopathology in depression','Computational models of speech'],
  ['Receptor binding in molecular pharmacology','Ligand binding kinetics at opioid receptors','Molecular epidemiology of diabetes'],
  ['Graph neural networks','Graph convolutional networks for traffic forecasting','Neural mechanisms of sleep'],
  ['Minimum wage and labor economics','Wage floors and hours worked','Labor economics of migration'],
  ['Reading instruction in primary schools','Literacy instruction for bilingual children','Teacher retention in primary schools'],
];
for (const [researchInterests,positive,negative] of cases) {
  test('Topical evidence beats adjacent high-activity work · '+researchInterests,()=>{
    const input={...profile,researchInterests,interestTags:[],methods:['fMRI']};
    const unrelated={...strong,publications:[negative,'Health behavior change','Climate science','Caregiver reactions to neuroimaging','Understanding behavior change'].map(paper)};
    const match=computeMatch(input,unrelated);
    assert.ok(match.fitScore<55,String(match.fitScore));
    assert.equal(buildDecisionBrief(unrelated,match,input).reading,undefined);
    assert.equal(draft(unrelated,input),'');
    const relevant={...strong,publications:[paper(negative),paper(positive)]};
    const result=computeMatch(input,relevant);
    assert.ok(result.fitScore>=75,String(result.fitScore));
    assert.equal(buildDecisionBrief(relevant,result,input).reading?.publication.title,positive);
    assert.ok(draft(relevant,input).includes(positive));
  });
}
test('Directory evidence requires the same institution and an unexpired record',()=>{
  const entry=supervisors({country:'US',query:'',doctoral:true})?.records.find(row=>'confirmed' in row);
  assert.ok(entry && 'confirmed' in entry);
  const row=directoryMatch(entry.name,entry.institution,entry.country,entry.source);
  assert.ok(row?.confirmed);
  assert.equal(directoryMatch(entry.name,'Different institution',entry.country),undefined);
  assert.equal(doctoral({...strong,fullName:row.name,institution:row.institution,directory:row,identityResolution:undefined,claims:[]}),true);
  assert.equal(doctoral({...strong,directory:{...row,expiry:'2001-01-01'}}),false);
});

test('a user priority excludes a different topic even with matching methods and tags',()=>{
  const student={...profile,primaryTopic:'gambling',researchInterests:'Decision neuroscience',interestTags:['neuroeconomics'],methods:['fMRI']};
  const off=computeMatch(student,{...strong,publications:[paper('Decision neuroscience in neuroeconomics')]});
  assert.equal(off.fitScore,0);
  const on=computeMatch(student,{...strong,publications:[paper('Wagering and decision neuroscience')]});
  assert.ok(on.fitScore>=75);
});

import { resultGroup } from '../src/lib/relevance';
import { affiliationLabel, verifiedFaculty } from '../src/lib/appointments';

test('the same faculty and doctoral checks apply to every field and country',()=>{
  for (const country of ['US','GB','CA','AU']) {
    const entry=supervisors({country,query:'',doctoral:true})!.records.find(row=>'confirmed' in row);
    assert.ok(entry && 'confirmed' in entry);
    const name='Dr. '+entry.name;
    const institution='The '+entry.institution;
    const directory=directoryMatch(name,institution,country);
    assert.ok(directory);
    const p={...strong,fullName:name,institution,directory,countryCode:country,identityResolution:undefined,claims:[]};
    assert.ok(verifiedFaculty(p) && doctoral(p));
    for (const changed of [{fullName:'Other Person'},{institution:institution+' satellite campus'},
      {directory:{...directory,grant:true}},{directory:{...directory,expiry:'2000-01-01'}}]) {
      assert.equal(verifiedFaculty({...p,...changed}),false);
      assert.equal(doctoral({...p,...changed}),false);
    }
  }
});

test('dated publication affiliations stay available without implying a current appointment',()=>{
  for(const [fullName,institution,last] of [['Yingzhen Jia','Boston University',2024],['John T. Gale','Emory University',2021]] as const){
    const p={...strong,fullName,institution,profileOrigin:'discovery' as const,directory:undefined,affiliationHistory:[{institution,years:[last]}]};
    assert.equal(doctoral(p),false);
    assert.ok(affiliationLabel(p).includes(String(last)));
    const match=computeMatch(profile,p);
    assert.equal(resultGroup({...match,subscores:{...match.subscores,topic:95}},p),2);
  }
});

test('all scoring modes ignore legacy career, network and activity preferences',()=>{
  const altered={...profile,careerGoal:'Industry' as const,preferences:{...profile.preferences,network:999,activity:999,careerAlignment:999}};
  for(const mode of [undefined,true,false]){
    const result=computeMatch(altered,strong,undefined,mode);
    assert.equal(result.fitScore,computeMatch(profile,strong,undefined,mode).fitScore);
    assert.equal(result.subscores.careerAlignment,0);
    assert.ok(result.scoreAudit.weightedInputs.every(i=>!i.weight || ['topic','methods'].includes(i.dimension)));
  }
});

test('Strong recommendations require an applicant topic, faculty evidence and distinct recent work',()=>{
  const entry=supervisors({country:'US',query:'',doctoral:true})?.records.find(row=>'confirmed' in row);
  assert.ok(entry && 'confirmed' in entry);
  const input={...profile,researchInterests:'Gambling and decision neuroscience',interestTags:[]};
  const a=paper('Gambling and decision neuroscience');
  const b={...paper('Decision neuroscience of gambling behavior'),id:'https://openalex.org/W456'};
  const p={...strong,profileOrigin:'discovery' as const,fullName:entry.name,institution:entry.institution,countryCode:entry.country,directory:entry,identityResolution:undefined,claims:[],publications:[a,b]};
  assert.equal(resultGroup(computeMatch(input,p),p),0);
  for(const publications of [[a],[a,{...b,title:a.title}],[a,{...b,year:year-6}],[a,{...b,id:a.id}]]) {
    const candidate={...p,publications};
    assert.equal(resultGroup(computeMatch(input,candidate),candidate),1);
  }
  const lead={...p,directory:undefined};
  assert.equal(resultGroup(computeMatch(input,lead),lead),1);
  assert.equal(alignmentLabel(computeMatch({...input,researchInterests:'',browseOnly:true},p),p),'Unknown');
  const old={...p,publications:[{...a,year:year-6}]};
  assert.equal(resultGroup(computeMatch(input,old),old),2);
});

test('Interleaved concepts count when the title contains all requested terms',()=>{
  const input={...profile,researchInterests:'Reading instruction and reading comprehension',interestTags:[]};
  const p={...strong,publications:[paper('Reading comprehension instruction in schools')]};
  assert.equal(computeMatch(input,p).assessment?.recentDirect,1);
});

import {relevance} from '../src/lib/relevance';
for(const [topic,collision,bridge] of [
  ['working memory','Working memory hardware and cache memory','Working memory hardware for EEG studies of cognitive control'],
  ['reading instruction','Reading instruction and open reading frame analysis','Reading instruction in the biology classroom using DNA sequencing'],
  ['neural networks','Neural networks of neurons in the cerebral cortex','Artificial neural networks for classification of cortical neurons'],
]){
  test('discipline collisions preserve interdisciplinary evidence for '+topic,()=>{
    const input={...profile,field:'',primaryTopic:topic,researchInterests:topic};
    assert.equal(relevance(input,paper(collision)).score,0);
    assert.ok(relevance(input,paper(bridge)).score>0);
  });
}

import { sanitizePersistedProfessors } from '../src/lib/recommendations';

test('task-only mentions do not imply gambling research',()=>{
  const input={...profile,researchInterests:'gambling decision neuroscience',interestTags:[]};
  const task=paper('Decision neuroscience in the Iowa Gambling Task');
  assert.equal(relevance(input,task).score,0);
  assert.ok(relevance(input,{...task,abstract:'Participants had gambling disorder.'}).score>=55);
  assert.ok(relevance({...input,researchInterests:'Iowa Gambling Task'},task).score>=55);
});

test('normalize country and group publication versions with both links',()=>{
  const original=paper('Working Memory');
  const version={...paper('WORKING MEMORY.'),id:'https://openalex.org/W456'};
  const [p]=sanitizePersistedProfessors([{...strong,countryCode:'DE',publications:[original,version]}]);
  assert.equal(p.country,'Germany');
  assert.equal(p.publications.length,1);
  assert.deepEqual(p.publications[0].versions,[version.id]);
});

test('shared phrases suppress redundant words',async()=>{
  const {relevance}=await import('../src/lib/relevance');
  const text='working memory and selective attention';
  const result=relevance({...profile,field:'Any discipline',primaryTopic:'',researchInterests:text},paper(text));
  assert.deepEqual(result.shared,['working memory','selective attention']);
});
