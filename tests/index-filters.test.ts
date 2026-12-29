import {test} from 'node:test';
import assert from 'node:assert/strict';
import {queryFaculty} from '../server/faculty/query';
import {directoryDiscovery} from '../server/faculty/research';
import {indexFilters,matchesIndexFilters} from '../src/lib/index-filters';
import type {FacultyPage,Supervisor} from '../src/lib/faculty-index';
import type {StudentProfile} from '../src/types';

test('directory constraints find records off the first page and page within the filtered set',async()=>{
  const search=async(department='',offset=0)=>{
    const {body}=await queryFaculty({mode:'suggest',country:'US',query:'Colorado School of Mines',offset,indexFilters:{department}});
    return body as FacultyPage;
  };
  const original=await search();
  const physics=await search('physics');
  const names=new Set((original.records as Supervisor[]).map(r=>r.name));
  assert.ok((physics.records as Supervisor[]).some(r=>!names.has(r.name)));
  assert.ok((physics.records as Supervisor[]).every(r=>/physics/i.test(r.field)));
  assert.ok(physics.total!<original.total!);
  const next=await search('physics',10);
  assert.equal(next.total,physics.total);
  assert.equal(next.records.length>0,physics.more);
  assert.equal((await search('no such subject')).total,0);
});

test('topic constraints precede ranking limits, expansion and pool counts',()=>{
  const p={field:'Any discipline',researchInterests:'psychology',methods:[],preferredCountries:['US']} as StudentProfile;
  const initial=directoryDiscovery(p,false);
  const constrained={...p,indexFilters:indexFilters({institution:'University of Iowa'})};
  const first=directoryDiscovery(constrained,false);
  const expanded=directoryDiscovery(constrained,true);
  assert.ok(first.leads.some(r=>!initial.leads.some(old=>old.id===r.id)));
  assert.ok(expanded.leads.every(r=>r.institution.includes('University of Iowa')));
  assert.equal(first.discoveryMeta.poolSize,expanded.leads.length);
  assert.equal(directoryDiscovery({...constrained,indexFilters:indexFilters({institution:'University of Iowa',method:'nonexistent'})},false).leads.length,0);
});

test('project evidence stays separate from supervision and method filters match complete terms',()=>{
  const p={field:'Any discipline',researchInterests:'cancer',methods:[],preferredCountries:['US'],indexFilters:indexFilters({projects:true})} as StudentProfile;
  const results=directoryDiscovery(p,false);
  assert.ok(results.leads.length);
  assert.ok(results.leads.every(r=>!r.department && r.directory?.field));
  const department=results.leads[0].directory!.field.split(' ')[0];
  assert.equal(directoryDiscovery({...p,indexFilters:indexFilters({projects:true,department})},false).leads.length,0);
  assert.equal(matchesIndexFilters(results.leads[0],{department}),false);
  assert.ok(results.leads.every(r=>r.directory?.grant && !r.directory.confirmed));
  assert.equal(directoryDiscovery({...p,doctoralOnly:true},false).leads.length,0);
  const professor={...results.leads[0],directory:undefined,department:'Psychology',publications:[{id:'1',title:'EEG study',year:2026,keywords:[],methods:['fMRI']}]};
  assert.ok(matchesIndexFilters(professor,{department:'Psychology',method:'fMRI'}));
  assert.ok(!matchesIndexFilters(professor,{method:'MRI'}));
  assert.equal(indexFilters({institution:5,projects:'true'}),undefined);
});
