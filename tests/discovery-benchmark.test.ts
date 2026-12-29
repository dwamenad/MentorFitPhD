import { test } from 'node:test';
import assert from 'node:assert/strict';
import { researchListings, researchPhrases } from '../server/faculty/research';
import { resolveInstitution } from '../server/discovery';
import { buildDiscoveryQueries } from '../server/services/openalex';
import { validate } from '../tools/directory-sync';
import { header } from '../server/faculty/directory';
import rows from '../server/faculty/research-profiles.json' with {type:'json'};
import type {StudentProfile} from '../src/types';

const profile=(topic:string)=>({field:'Any discipline',researchInterests:topic,methods:[],preferredCountries:['US']} as StudentProfile);

test('topic expansion spans disciplines without crossing unrelated topics',()=>{
  for(const [topic,alias] of [['urban planning','city planning'],['photovoltaics','solar cells'],['labor economics','labour economics'],['ancient dna','paleogenomics']]){
    assert.ok(buildDiscoveryQueries(profile(topic),true).includes(alias));
    assert.ok(researchPhrases(topic).direct.includes(alias));
    assert.ok(!researchPhrases(topic).direct.includes('gambling'));
  }
});
test('reviewed directory evidence stays separate from publication and doctoral claims',t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-26')});
  validate([header,...rows]);
  const p=profile('neuroeconomics');
  const results=researchListings(p,false);
  const names=['Glimcher','Rangel','Camerer','Kable','Huettel','Knutson','Levy','Padoa-Schioppa','Platt','Hsu','O’Doherty','Niv','Montague','Delgado','Venkatraman','Nave'];
  for(const name of names) assert.equal(results.filter(r=>r.fullName.endsWith(name)).length,1,name);
  assert.ok(results.every(r=>!r.publications.length && r.countryCode==='US' && r.directory?.source.startsWith('https://')));
  assert.ok(results.some(r=>r.directory?.connection==='field'));
  assert.ok(researchListings({...p,doctoralOnly:true},false).every(r=>r.directory?.confirmed));
  assert.ok(!researchListings(profile('medieval manuscript illumination'),true).some(r=>names.some(n=>r.fullName.endsWith(n))));
  const institutions=[{display_name:'California Institute of Technology',country_code:'US'},{display_name:'Another university',country_code:'MX'}];
  const author={id:'example',display_name:'Antonio Rangel',last_known_institutions:institutions};
  assert.equal(resolveInstitution(author)?.country_code,'US');
  assert.equal(resolveInstitution({...author,display_name:'Other Author'}),undefined);
});

test('independent campus listings and federal projects stay separate and expire',t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-28')});
  const faculty=researchListings(profile('urban planning'),false);
  assert.ok(faculty.some(p=>p.directory?.source.includes('catalog.iastate.edu')));
  const solar=researchListings(profile('photovoltaics'),false);
  const grants=solar.filter(p=>p.directory?.grant);
  assert.ok(grants.length>0);
  assert.ok(grants.every(p=>!p.directory?.confirmed && !p.publications.length));
  assert.ok(solar.some(p=>!p.directory?.grant && p.directory?.source.includes('.edu/')));
  assert.ok(solar.every(p=>!p.directory?.confirmed && !p.publications.length));
  assert.equal(researchListings({...profile('photovoltaics'),doctoralOnly:true},false).length,0);
  t.mock.timers.tick(181*86400000);
  assert.deepEqual(researchListings(profile('urban planning'),false),[]);
  assert.deepEqual(researchListings(profile('photovoltaics'),false),[]);
});

test('field expansion is directional and preserves reviewed faculty evidence boundaries',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-28')});
  const subjects=(await import('../server/faculty/profile-subjects.json',{with:{type:'json'}})).default;
  validate([header,...subjects]);
  assert.ok(researchPhrases('decision science').direct.includes('decision making'));
  assert.ok(researchPhrases('artificial intelligence').direct.includes('computer vision'));
  assert.ok(!researchPhrases('computer vision').direct.includes('reinforcement learning'));
  const sources=new Set(subjects.map(x=>x[7]));
  const topic=profile('computational psychiatry');
  const hits=researchListings(topic,false).filter(p=>sources.has(p.directory!.source));
  assert.ok(hits.length>0);
  assert.ok(hits.every(p=>!p.directory?.confirmed && !p.publications.length));
  assert.ok(!researchListings({...topic,doctoralOnly:true},true).some(p=>sources.has(p.directory!.source)));
  t.mock.timers.tick(181*86400000);
  assert.equal(researchListings(topic,true).length,0);
});
