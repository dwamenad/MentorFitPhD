import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeMatch } from '../src/lib/mentor-engine';
import { buildDecisionBrief } from '../src/lib/decision-brief';
import { draft } from '../src/lib/applications';
import { doctoral } from '../src/lib/relevance';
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
