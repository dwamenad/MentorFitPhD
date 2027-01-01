import {identityIssue} from '../src/lib/faculty-identity';
import test from 'node:test';
import assert from 'node:assert/strict';
import {candidates} from '../server/faculty/candidates';
import {directoryDiscovery} from '../server/faculty/research';
import {queryFaculty} from '../server/faculty/query';
import {doctoral,relevance} from '../src/lib/relevance';
import {verifiedFaculty} from '../src/lib/appointments';
import {indexFilters} from '../src/lib/index-filters';
import type {StudentProfile} from '../src/types';
import type {FacultyPage,Supervisor} from '../src/lib/faculty-index';

const profile={field:'Any discipline',researchInterests:'machine learning',methods:[],preferredCountries:['US']} as StudentProfile;
test('local authors have stable IDs and no inferred teaching roles',async t=>{
  const now=Date.parse('2026-12-30T19:00:00Z');
  t.mock.timers.enable({apis:['Date'],now});
  const all=candidates({now});
  assert.equal(new Set(all.map(r=>r.candidate!.id)).size,all.length);
  // Snapshot checks run after the last observation in this release.
  assert.ok(all.every(r=>!identityIssue(r.name)));
  assert.equal(all.length,95961);
  assert.equal(all.filter(r=>r.candidate!.publications.length).length,82997);
  assert.ok(all.every(r=>!r.confirmed && !r.candidate!.directory));
  const sample=all.find(r=>!r.candidate!.publications.length && r.name.length>5)!;
  assert.ok(sample);
  assert.ok(!verifiedFaculty(sample.candidate!) && !doctoral(sample.candidate!));
  for(const query of [sample.source.split('/').pop(),sample.name]){
    const result=await queryFaculty({mode:'suggest',country:'US',query,indexFilters:{evidence:'authors',institution:sample.institution}});
    assert.ok(((result.body as FacultyPage).records as Supervisor[]).some(r=>r.candidate?.id===sample.candidate?.id));
  }
  assert.deepEqual(candidates({now:now+32*86400000}),[]);
});

test('publication filtering scopes the entire pool and respects supervision boundaries',t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-30T19:00:00Z')});
  const p={...profile,indexFilters:indexFilters({evidence:'authors'})};
  const one=directoryDiscovery(p,true);
  const two=directoryDiscovery(p,true,1);
  const rows=[...one.leads,...two.leads];
  assert.ok(two.leads.length>0);
  assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
  assert.ok(rows.every(r=>r.publications.length && !r.directory && r.candidateEvidence));
  assert.deepEqual(directoryDiscovery({...p,doctoralOnly:true},false).leads,[]);
  assert.deepEqual(directoryDiscovery({...p,preferredCountries:['CA']},false).leads,[]);
  assert.deepEqual(directoryDiscovery({...p,indexFilters:indexFilters({evidence:'authors',department:'Physics'})},false).leads,[]);
  assert.ok(directoryDiscovery({...p,indexFilters:indexFilters({evidence:'faculty'})},true).leads.every(r=>r.directory && !r.directory.grant));
});

test('directional subfields and related topics have distinct scores',()=>{
  const score=(researchInterests:string,title:string)=>relevance({...profile,researchInterests},{title,year:2026,keywords:[]},2026).score;
  assert.ok(score('machine learning','Federated learning for sensors')>=55);
  assert.ok(score('neuroeconomics','Reward processing in adults')>0);
  assert.ok(score('neuroeconomics','Reward processing in adults')<55);
  assert.equal(score('neuroeconomics','Deep reinforcement learning for power grids'),0);
  assert.equal(score('AI ethics','Deep learning for sensors'),0);
});

test('publication candidates cannot displace directory results',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-30T19:00:00Z')});
  const {researchListings}=await import('../server/faculty/research');
  for(const expanded of [false,true]){
    const result=directoryDiscovery(profile,expanded);
    assert.deepEqual(result.leads.filter(row=>!row.candidateEvidence),researchListings(profile,expanded));
    assert.ok(result.leads.some(row=>row.candidateEvidence));
    assert.equal(result.discoveryMeta.poolSize,result.discoveryMeta.directoryCount!+result.discoveryMeta.publicationCount!);
    assert.equal(result.discoveryMeta.resultPages,Math.max(Math.ceil(result.discoveryMeta.directoryCount!/150),Math.ceil(result.discoveryMeta.publicationCount!/40)));
  }
});

test('semantic evidence is work-specific and requires supported query terms',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-30T19:00:00Z')});
  const {semanticWorks}=await import('../server/faculty/semantic');
  const works=semanticWorks('brain imaging');
  assert.ok(works.size>0);
  assert.ok([...works.values()].every(score=>score>=.38 && score<=1.000001));
  assert.equal(semanticWorks('brain imaging zzzzunknown').size,0);
  const rows=candidates({topic:{direct:['brain imaging'],related:[],field:'Any discipline'}});
  const matches=rows.filter(r=>r.candidate?.candidateEvidence==='semantic');
  assert.ok(matches.length>0);
  for(const row of matches){
    assert.ok(!row.confirmed && !row.candidate!.directory);
    assert.ok(row.candidate!.publications.every(p=>works.has(p.id.split('/').pop()!)));
  }
});

test('an unscoped author lookup prefers a mapped campus to an umbrella label without claiming an appointment',()=>{
  const now=Date.parse('2026-12-30T19:00:00Z');
  const [row]=candidates({name:'A5107849308',now});
  assert.equal(row?.unit,'110705');
  assert.equal(row?.confirmed,false);
  assert.equal(row?.candidate?.publications.length,0);
  const [system]=candidates({name:'A5107849308',institution:'University of California System',now});
  assert.equal(system?.institution,'University of California System');
});
