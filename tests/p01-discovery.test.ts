import assert from 'node:assert/strict';
import {test} from 'node:test';
import {programFaculty} from '../server/faculty/programs';
import {programFor} from '../src/lib/program-evidence';
import {directoryDiscovery} from '../server/faculty/research';
import {doctoral,relevance} from '../src/lib/relevance';
import {publicationSearch} from '../server/services/publication-search';
import {sweepFaculty} from '../server/faculty/wide';
import {titleFallback} from '../server/services/paper-index';
import type {StudentProfile} from '../src/types';

const profile={field:'Any discipline',researchInterests:'neural science',methods:[],preferredCountries:['US']} as StudentProfile;
test('reviewed programs require the correct program, institution and exact URL',()=>{
  assert.ok(programFaculty.length>60);
  for(const p of programFaculty){
    const [field,source]=p.subjects[0],row={...p,field,source};
    assert.ok(programFor(row));
    assert.equal(programFor({...row,institution:'Another University'}),undefined);
    assert.equal(programFor({...row,source:source+'other'}),undefined);
  }
  for(const row of sweepFaculty.values())assert.equal(row.confirmed,false);
});
test('doctoral filters retain only the directly documented program',()=>{
  const r=directoryDiscovery({...profile,doctoralOnly:true,indexFilters:{institution:'New York University',evidence:'faculty',projects:false,method:'',department:''}},true);
  assert.ok(r.leads.length>30);
  assert.ok(r.leads.every(doctoral));
  assert.ok(r.leads.every((p,i)=>p.directory?.discoveryRank===i+1));
});
test('teaching titles are contextual evidence unless the query asks about education',()=>{
  const paper={title:'Teaching introductory organic chemistry',year:new Date().getFullYear(),keywords:[]};
  assert.ok(relevance({...profile,researchInterests:'organic chemistry'},paper).score<55);
  assert.ok(relevance({...profile,researchInterests:'teaching organic chemistry'},paper).score>=55);
});
test('title fallback discloses limited evidence and cannot imply doctoral advising',async()=>{
  const p={...profile,researchInterests:'artificial intelligence'};
  const unavailable=async()=>{throw Error('offline')};
  const offline=async(q:StudentProfile)=>titleFallback(q,Date.parse('2026-12-31'));
  const result=await publicationSearch(p,unavailable,offline);
  assert.match(result.discoveryMeta.sources[0].detail,/title matches only/);
  await assert.rejects(publicationSearch({...p,doctoralOnly:true},unavailable,offline),/offline/);
  await assert.rejects(publicationSearch({...p,preferredCountries:['GB']},unavailable,offline),/offline/);
});
