import test from 'node:test';
import assert from 'node:assert/strict';
import {academicSubject, identityIssue, nameVariant} from '../src/lib/faculty-identity';
import {validDirectory,verifiedFaculty} from '../src/lib/appointments';
import {doctoral} from '../src/lib/relevance';
import {buildWorkspaceState} from '../src/lib/workspace';
import {queryFaculty} from '../server/faculty/query';
import type {Professor} from '../src/types';

test('department links, labs and groups cannot become named advisors',()=>{
  const landing='https://faculty.rpi.edu/departments/computer-science';
  for(const label of ['Computer Science','Mathematical Sciences','Artificial Intelligence','Machine Learning','Data Science','Public Health','Psychology','Electrical Engineering']){
    assert.ok(academicSubject(label));
    assert.ok(identityIssue(label));
  }
  for(const label of ['Project Overview','Jacobs Lab','Editorial Team','Georgetown University','Deputy General Counsel'])assert.ok(identityIssue(label));
  assert.ok(identityIssue('Alex Science',landing));
  assert.ok(identityIssue('Jane Garcia','https://school.edu/departments/garcia'));
  assert.ok(identityIssue('Jane Garcia','https://school.edu/people/smith'));
  assert.ok(identityIssue('Jane Garcia','https://other.edu/people/garcia',undefined,undefined,'school.edu'));
  assert.equal(identityIssue('Ana García','https://school.edu/people/garcia/index.html',undefined,undefined,'school.edu'),undefined);
  for(const name of ['Ashley Group','John Board','김민석','Mary O’Neill','Wei Li','Vivek Thumbigere Math']) assert.equal(identityIssue(name),undefined);
  assert.equal(academicSubject('Temple Psychology'),false);
});
test('stale department records cannot receive badges or return on workspace restore',()=>{
  const institution='Rensselaer Polytechnic Institute';
  const name='Computer Science';
  const p={id:'roster-'+encodeURIComponent(name+'|'+institution),fullName:name,urls:{},institution,countryCode:'US',profileOrigin:'discovery',
    directory:{name,institution,country:'US',field:'Mathematical Sciences',role:'Professor',confirmed:true,checked:new Date().toISOString(),
    source:'https://faculty.rpi.edu/departments/mathematical-sciences',profileUrl:'https://faculty.rpi.edu/departments/computer-science'}} as Professor;
  assert.equal(validDirectory(p),false);
  assert.equal(verifiedFaculty(p),false);
  assert.equal(doctoral(p),false);
  const saved=buildWorkspaceState({studentProfile:null,professors:[p],discoveryMeta:null,shortlistIds:[p.id],comparisonIds:[p.id]});
  assert.deepEqual([saved.professors,saved.shortlistIds,saved.comparisonIds],[[],[],[]]);
});
test('real faculty suggestions never return the RPI department as a person',async()=>{
 const {status,body}=await queryFaculty({mode:'suggest',country:'',query:'Computer Science'});
 assert.equal(status,200);
 assert.ok('records' in body);
 for(const r of body.records)if('confirmed' in r)assert.ok(!identityIssue(r.name,r.profileUrl,r.institution,r.field));
});

test('missing middle names and compatible initials are suggestions, never identity joins',async()=>{
  assert.ok(nameVariant('ana diaz','ana maria diaz'));
  assert.ok(nameVariant('ana m diaz','ana maria diaz'));
  assert.ok(!nameVariant('ana p diaz','ana maria diaz'));
  assert.ok(!nameVariant('ana diaz','ann diaz'));
  assert.ok(!nameVariant('ana psychology diaz','ana diaz'));
  assert.ok(!nameVariant('diaz','ana diaz'));
  const {body}=await queryFaculty({mode:'suggest',country:'US',query:'Owen Biesel'});
  assert.ok('records' in body && body.records.some(r=>r.name==='Owen D. Biesel' && 'confirmed' in r && !r.confirmed));
});
