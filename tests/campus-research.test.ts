import {test} from 'node:test';
import assert from 'node:assert/strict';
import {campusResearch} from '../server/faculty/campus-research';
import {supervisors} from '../server/faculty/supervisors';
import {researchListings} from '../server/faculty/research';
import type {StudentProfile} from '../src/types';

test('campus publications stay with the correct person and expire independently',()=>{
  const name='Abdullah Yildizbasi';
  const row=supervisors({query:name,country:'US'})?.records.find(p=>'name' in p && p.name===name);
  assert.ok(row && 'confirmed' in row && row.research);
  const research=row.research;
  assert.ok(research.interests.includes('Supply Chain Management'));
  assert.ok(research.publications.some(p=>p.id==='https://doi.org/10.1016/j.jclepro.2024.144553'));
  assert.equal(campusResearch({...row,grant:true}),undefined);
  assert.equal(campusResearch({...row,institution:'Another University'}),undefined);
  assert.equal(campusResearch({...row,profileUrl:research.source+'/different'}),undefined);
  assert.equal(campusResearch(row,Date.parse(research.checked)+180*86400000),undefined);
  assert.equal(campusResearch(row,Date.parse(research.checked)-1),undefined);
});

test('a campus-linked paper can surface its author without conferring supervision',()=>{
  const p={field:'Any discipline',researchInterests:'transportation infrastructure',methods:[],
    preferredCountries:['US'],indexFilters:{institution:'University of Alabama in Huntsville',evidence:'faculty'}} as StudentProfile;
  const match=researchListings(p,true).find(r=>r.fullName==='Abdullah Yildizbasi');
  assert.ok(match?.publications.some(r=>r.id==='https://doi.org/10.1016/j.jclepro.2024.144553'));
  assert.match(match.directory?.matchedResearch??'',/transportation infrastructure/i);
  assert.equal(match.directory?.confirmed,false);
  assert.ok(!researchListings({...p,doctoralOnly:true},true).some(r=>r.fullName===match.fullName));
});

test('a campus-linked ORCID provides dated publications without changing appointment evidence',()=>{
  const row=supervisors({country:'US',query:'Aleah S. Brock'})?.records.find(r=>'name' in r && r.name==='Aleah S. Brock');
  assert.ok(row && 'confirmed' in row);
  const link=row.research?.identity;
  assert.equal(link?.orcid,'https://orcid.org/0000-0001-9744-7324');
  assert.equal(link.author,'https://openalex.org/A5036289831');
  assert.ok(link.added.length);
  const later=campusResearch(row,Date.parse(link.expires)+31*86400000);
  assert.ok(!later?.identity);
  assert.ok(!later?.publications.some(p=>link.added.includes(p.title)));
  assert.equal(campusResearch({...row,grant:true}),undefined);
});
