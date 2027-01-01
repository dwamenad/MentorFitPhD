import { test } from 'node:test';
import assert from 'node:assert/strict';
import { usCatalog, usProfiles, projectProfile, usProjects } from '../server/faculty/us-index';
import schools from '../server/faculty/us-schools.json' with { type:'json' };
import { personKey } from '../src/lib/appointments';
import { researchListings, researchPhrases } from '../server/faculty/research';
import type { StudentProfile } from '../src/types';

test('automated profiles use campus evidence, unique names per campus and no inferred doctoral status',()=>{
  const rows=[...usProfiles(),...usProfiles(true)];
  assert.ok(rows.length);
  const seen=new Set<string>();
  const domains=new Map(schools.map(s=>[s.id,s.host]));
  for(const row of rows){
    const id=row.unit+'|'+personKey(row.name);
    assert.ok(!seen.has(id),id);
    seen.add(id);
    const [text,source]=row.subjects[0];
    const url=new URL(source);
    assert.equal(url.protocol,'https:');
    assert.ok(('.'+url.hostname).endsWith('.'+domains.get(row.unit!)));
    assert.doesNotMatch(text,/@|https?:|[<>]/);
    assert.equal(row.confirmed,false);
    assert.ok(!row.grant);
    assert.ok(Number.isFinite(Date.parse(row.checked)));
  }
  const generic=new Set(Array.from(usCatalog()).filter(p=>p.subjects[0][0]==='University faculty').map(p=>p.unit+'|'+personKey(p.name)));
  for(const p of usProfiles())assert.ok(!generic.has(p.unit+'|'+personKey(p.name)));
});

test('extracted topics enter discovery, expire, and do not pass a doctoral filter',t=>{
  const p=Array.from(usProfiles(true)).find(r=>r.subjects[0][0].split(' ').length>=4)!;
  t.mock.timers.enable({apis:['Date'],now:Date.parse(p.checked)+86400000});
  const profile={preferredCountries:['US'],field:'Any discipline',researchInterests:p.subjects[0][0],methods:[]} as StudentProfile;
  const find=(doctoralOnly:boolean)=>researchListings({...profile,doctoralOnly},true).find(x=>x.directory?.source===p.subjects[0][1]);
  assert.equal(find(false)?.fullName,p.name);
  assert.ok(!find(true));
  t.mock.timers.tick(181*86400000);
  assert.ok(!find(false));
});

test('compound topic expansion preserves qualifiers and direction',()=>{
  for(const [query,alias] of [
    ['behavioural modelling','behavioral modeling'],['GIS for archaeology','geographic information systems for archeology'],
    ['medieval art history','medieval history of art'],['NLP','computational linguistics'],
    ['pediatric MRI','paediatric magnetic resonance imaging'],
  ]) assert.ok(researchPhrases(query).direct.includes(alias),alias);
  assert.ok(!researchPhrases('pediatric MRI').direct.includes('mri'));
  assert.ok(!researchPhrases('computer vision').direct.includes('natural language processing'));
  assert.ok(!researchPhrases('organism').direct.includes('geographic information systems'));
});

test('reviewed project links require matching campus, full name, award and date',()=>{
  const now=Date.parse('2026-12-28');
  for(const [unit,name,id] of [
    ['167358','Aravind Nagulu','2513548'],
    ['167358','Aravind Nagulu','2519886'],
    ['190150','Dusan Bogunovic','11133030'],
    ['190150','Dusan Bogunovic','11162341'],
    ['190150','Dusan Bogunovic','11163212'],
    ['190150','Hanrui Zhang','11037155'],
    ['190150','Hanrui Zhang','11049082'],
    ['190150','Hanrui Zhang','11116894'],
    ['219356','Weiwei Zhang','2431845'],
    ['133650','Jinwei Liu','2400459'],
    ['133650','Jinwei Liu','2417643'],
    ['156125','Kapildeb Ambal','2328822'],
    ['156125','Zhiyong Shan','2452674'],
    ['166513','Christopher Skinner','2409315'],
    ['166513','Guangming Jing','2348740'],
    ['166513','James Garrison','DOI-299582-24'],
    ['166513','Joris Roos','2555784'],
    ['166513','Lei Chen','2347299'],
    ['166513','Lewis Tseng','2449640'],
    ['166513','Matthew Gage','2217246'],
    ['166513','Natalia Palacios','11053146'],
    ['167358','Ali Abur','2330377'],
    ['181002','Brian J. North','11085146'],
    ['190150','Francesca Bartolini','11178319'],
    ['190150','Francesca Bartolini','11297496'],
    ['219356','Guanghui Hua','2418755'],
    ['219356','Guanghui Hua','2308712'],
    ['240727','Sean McCrea','2230119'],
    ['104179','Jennifer Jenkins','HND-285001-22'],
    ['160755','Eric Dumonteil','11010756'],
    ['160755','Shengmin Yan','10947440'],
    ['160755','Shengmin Yan','11146494'],
    ['171100','Kristen Vroom','2417475'],
    ['190594','Nicora Placa','2122762'],
    ['194310','Zhan Zhang','2237097'],
    ['219356','Aritra Banerjee','2327384'],
    ['219356','Gazala Ameen','2334732'],
    ['219356','Michelle Lichtenberg','2437420'],
    ['219356','Semhar Michael','2428037'],
    ['219471','Haoran Sun','2247635'],
    ['236948','Joanne Wang','11129723'],
    ['236948','Joanne Wang','11179280'],
    ['236948','Joanne Wang','11314961'],
    ['104179','Jennifer Jenkins','HAA-284912-22'],
    ['104179','Takeshi Inomata','HB-301965-25'],
    ['126614','Lauren Blum','2442556'],
    ['152080','Anand Pillay','2054271'],
    ['152080','Matthew Novack','2644104'],
    ['163268','Cynthia Matuszek','2145642'],
    ['190150','Rebecca Anne Haeusler','11180238'],
    ['217925','Jeong-Ho Kim','11309760'],
    ['239169','Rashmi Sood','11141032'],
    ['106704','Kari Naylor','2313843'],['161457','Ling Cao','11161156'],
  ]){
    const project=Array.from(usProjects()).find(p=>p.unit===unit && p.name===name)!;
    const award=project.subjects.find(s=>s[1].endsWith(id))![1];
    assert.ok(projectProfile(unit,name,award,now));
    assert.equal(projectProfile('000000',name,award,now),undefined);
    assert.equal(projectProfile(unit,name.split(' ')[1],award,now),undefined);
    assert.equal(projectProfile(unit,name,award+'1',now),undefined);
    assert.equal(projectProfile(unit,name,award,now+181*86400000),undefined);
    assert.ok(project.grant && !project.confirmed);
  }
});

test('short AI queries retrieve whole terms and preserve compound qualifiers',()=>{
  const make=(researchInterests:string)=>({field:'Any discipline',preferredCountries:['US'],methods:[],researchInterests} as StudentProfile);
  const results=researchListings(make('AI'),false);
  assert.ok(results.length);
  assert.ok(researchPhrases('AI ethics').direct.includes('artificial intelligence ethics'));
  assert.ok(!researchPhrases('AI ethics').direct.includes('machine learning'));
  assert.ok(!researchPhrases('chair').direct.includes('artificial intelligence'));
  assert.ok(researchListings(make('AI ethics'),true).filter(r=>r.directory?.connection==='topic')
    .every(r=>/\bethics\b/i.test(r.directory?.matchedResearch ?? r.directory?.field ?? r.department)));
});

test('diagnostic ranking includes omitted candidates without changing results',()=>{
  const profile={field:'Any discipline',preferredCountries:['US'],methods:[],researchInterests:'political science'} as StudentProfile;
  let count=0;
  const results=researchListings(profile,false,all=>{count=all.length});
  assert.ok(count>results.length);
  assert.deepEqual(results,researchListings(profile,false));
});
