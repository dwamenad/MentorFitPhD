import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { Roster, populate, parseSearch, search } from '../server/faculty/index';
import { fetch as guest } from '../api/faculty-index';

import { supervisors } from '../server/faculty/supervisors';
import schools from '../server/faculty/us-schools.json' with { type:'json' };
import { faculty } from '../server/faculty/coverage';

const row = {
  ID_PESSOA:'12345', NM_DOCENTE:'Álvaro Silva', AN_BASE:'2024', DS_CATEGORIA_DOCENTE:'PERMANENTE',
  NM_ENTIDADE_ENSINO:'Universidade Modelo', SG_ENTIDADE_ENSINO:'UMD', NM_PROGRAMA_IES:'Psicologia',
  NM_AREA_CONHECIMENTO:'Cognição', NM_GRAU_PROGRAMA:'MESTRADO/DOUTORADO',
  NR_DOCUMENTO_DOCENTE:'private', AN_NASCIMENTO_DOCENTE:'private',
};

test('deduplicate appointments by CAPES ID, retain homonyms and reject conflicts',()=>{
  const roster = new Roster();
  roster.add(row,2024);
  roster.add(row,2024);
  roster.add({...row, ID_PESSOA:'90'},2024);
  roster.add({...row, ID_PESSOA:'42'},2024);
  roster.add({...row, ID_PESSOA:'42',NM_DOCENTE:'Different Name'},2024);
  roster.add({...row, ID_PESSOA:'42'},2024);
  roster.add({...row, ID_PESSOA:''},2024);
  assert.equal(roster.people.size,2);
  assert.equal(roster.conflicts.size,1);
  assert.equal(roster.rejected,1);
  assert.equal(roster.people.get('12345')?.appointments.length,1);
  assert.doesNotMatch(JSON.stringify([...roster.people.values()]),/private|12345/);
});

test('latest records, accent folding, same appointment filters and stable pagination',()=>{
  const roster = new Roster();
  roster.add({...row, AN_BASE:'2020', NM_PROGRAMA_IES:'Old program'},2020);
  roster.add(row,2024);
  roster.add({...row,NM_ENTIDADE_ENSINO:'Other School',SG_ENTIDADE_ENSINO:'XYZ',NM_GRAU_PROGRAMA:'MESTRADO'},2024);
  for(let i=0;i<12;i++) roster.add({...row,ID_PESSOA:String(i+1),NM_DOCENTE:'Person '+String.fromCharCode(i+65),AN_BASE:'2019'},2019);
  const db = new DatabaseSync(':memory:');
  try {
    populate(db,roster);
    const find = (input:object)=>search(db,parseSearch(input)!);
    assert.equal(find({query:'alvaro cognicao'}).records[0].appointments.length,2);
    const result = find({query:'alvaro',doctoral:true}).records[0];
    assert.deepEqual(result.appointments.map(a=>a.acronym),['UMD']);
    assert.equal(find({query:'old'}).records.length,0);
    assert.equal(find({query:'',institution:'XYZ',doctoral:true}).records.length,0);
    assert.equal(find({query:'person'}).records.length,0);
    const input = {query:'person',historical:true};
    const first = find(input), second = find({...input,offset:10});
    assert.equal(first.more,true);
    assert.equal(second.more,false);
    assert.equal(new Set([...first.records,...second.records].map(r=>r.name)).size,12);
    assert.deepEqual(first,find(input));
  } finally { db.close(); }
});

test('guest directory bounds input and fails closed when disabled',async()=>{
  for(const input of [{query:'*'}, {query:'a'}, {query:'abc',offset:-1}, {query:'abc',doctoral:'true'}, {query:'x'.repeat(121)}]){
    assert.equal(parseSearch(input),undefined);
  }
  const request = (body:string)=>new Request('https://example.test/api/faculty-index',{method:'POST',body});
  assert.equal((await guest(request('x'.repeat(2100)))).status,413);
  assert.equal((await guest(request('{}'))).status,400);
  const before = process.env.FACULTY_INDEX_ENABLED;
  try {
    process.env.FACULTY_INDEX_ENABLED='false';
    assert.equal((await guest(request(JSON.stringify({country:'US',query:''})))).status,503);
    const res=await guest(request('{"query":"Psicologia"}'));
    assert.equal(res.status,503);
    assert.equal((await res.json()).code,'SERVICE_UNAVAILABLE');
  } finally {
    if (before === undefined) delete process.env.FACULTY_INDEX_ENABLED;
    else process.env.FACULTY_INDEX_ENABLED=before;
  }
});

test('reviewed PhD sources are country scoped, paged and distinct',()=>{
  const now=Array.from(faculty()).reduce((latest,p)=>Math.max(latest,Date.parse(p.checked)),0);
  const keys = new Set<string>();
  const hosts = new Set(['www.uwo.ca','psychology.uwo.ca','economics.uwo.ca','history.uwo.ca',
    'biology.queensu.ca','www.queensu.ca','www.econ.queensu.ca','www.chem.queensu.ca',
    'neuroscience.wustl.edu','sasn.rutgers.edu','ed261.u-paris.fr','www.nottingham.ac.uk','hsc.wvu.edu','telfer.uottawa.ca','www.psychol.cam.ac.uk','www.utas.edu.au',
    'projects.gradschool.duke.edu','academiccatalog.umd.edu','www.grad.ubc.ca',
    'staffprofiles.bournemouth.ac.uk','www.sheffield.ac.uk','business-school.exeter.ac.uk',
    'comp.anu.edu.au','regnet.anu.edu.au','about.uq.edu.au','www.memphis.edu','www.coastal.edu',
    'graduatestudies.mines.edu','www.mtsu.edu','www.bucknell.edu','www.uwlax.edu']);
  for (const person of faculty()) {
    assert.ok(Date.parse(person.checked)<=Date.now() && person.name.trim() && !person.name.includes('@'));
    const key=person.institution+'|'+person.name.toLowerCase();
    assert.ok(!keys.has(key),key);
    keys.add(key);
    assert.ok(person.subjects.length);
    for (const [field,source] of person.subjects) {
      const url=new URL(source);
      const domain=schools.find(s=>s.id===person.unit)?.host;
      const university=domain && (url.hostname===domain || url.hostname.endsWith('.'+domain));
      assert.ok(field && url.protocol==='https:' && (person.grant
        ? url.hostname==='www.nsf.gov' && !person.confirmed && /^\d+$/.test(url.searchParams.get('AWD_ID')??'')
        : university || hosts.has(url.hostname)));
    }
  }
  assert.ok(keys.size >= 10000);
  for(const country of ['US','CA','GB','AU','FR']){

    const rows=Array.from(faculty(country)).filter(p=>!p.grant);
    const count=rows.filter(p=>p.confirmed).length;
    const first=supervisors({country,query:''},now)!;
    assert.equal(first.profiles,rows.length);
    assert.ok(new Set(rows.map(row=>row.institution)).size>=(country==='FR'?1:2));
    assert.equal(first.confirmed,count);
    assert.ok(first.more && count>10);
    const next=supervisors({country,query:'',offset:10},now)!;
    assert.equal(new Set([...first.records,...next.records].map(p=>p.name)).size,20);
    const end=supervisors({country,query:'',doctoral:true,offset:count-1},now)!;
    assert.equal(end.records.length,1);
    assert.equal(end.more,false);
    assert.equal(end.total,count);
    assert.ok(end.records.every(p=>'confirmed' in p && p.confirmed));
  }
  assert.equal(supervisors({country:'AU',institution:'UQ',query:'',doctoral:true},now)?.total,0);
  const astronomy=supervisors({country:'CA',institution:'UBC',query:'Astronomy',doctoral:true},now)!;
  assert.ok(astronomy.records.length && astronomy.records.every(r=>'source' in r && r.source.includes('phd-astronomy')));
  assert.equal(supervisors({country:'US',query:'Daniel Abadi',institution:'UMD'},now)?.total,1);
  assert.equal(supervisors({country:'US',query:'Hossein Abbasi',institution:'UMD'},now)?.total,0);
  assert.equal(supervisors({country:'GB',query:'denes szuc'},now)?.records[0]?.name,'Dénes Szücs');
  assert.equal(supervisors({country:'CA',query:'finance',institution:'uottawa'},now)?.records.filter(r=>r.name==='Kaouthar Lajili').length,1);
  const brundage=supervisors({country:'US',query:'Brundage'},now)!.records;
  assert.equal(brundage.length,1);
  assert.ok('source' in brundage[0] && brundage[0].source.includes('catalog.tamu.edu') && !brundage[0].confirmed);
  assert.equal(supervisors({country:'AU',query:'',institution:'WVU'},now)?.records.length,0);
  assert.equal(supervisors({country:'GB',query:''},now+180*86400000)?.profiles,0);
  assert.equal(supervisors({country:'GB',query:''},Date.parse('2026-12-20')-1)?.profiles,0);
  for(const country of ['UK','__proto__',null,[]]) assert.equal(supervisors({country,query:''}),undefined);

});

test('US campus search reconciles all research institutions and separates faculty from headcounts',()=>{
  const now=Date.parse('2026-12-22');
  const input={country:'US',query:'',mode:'schools'};
  const ids = new Set<string>();
  let listed=0, eligible=0, populated=0;
  for(let offset=0;offset<891;offset+=10){
    const page=supervisors({...input,offset},now)!;
    assert.equal(page.total,891);
    assert.equal(page.more,offset+10<891);
    for(const row of page.records){
      assert.ok('id' in row && /^\d{6}$/.test(row.id) && row.name && row.state);
      ids.add(row.id);
      listed+=row.listed;
      eligible+=row.eligible;
      if(row.listed) populated++;
      assert.equal(supervisors({country:'US',query:'',unit:row.id},now)?.total,row.listed);
    }
  }
  assert.deepEqual([ids.size,populated,listed,eligible],[891,118,9095,201]);
  assert.equal(supervisors({...input,doctoral:true},now)?.total,7);
  assert.equal(supervisors({...input,institution:'198419',query:'Computer Science'},now)?.total,1);
  assert.equal(supervisors({...input,country:'AU'},now),undefined);
  assert.equal(supervisors({...input,mode:'people',unit:'bogus'},now),undefined);
  assert.equal(supervisors({...input,mode:'people',unit:'220978',doctoral:true},now)?.total,0);
  // Each Memphis listing ages out separately at the 180-day boundary.
  const memphis=Array.from(faculty('US')).filter(r=>r.unit==='220862' && !r.grant);
  for(const day of ['2027-01-02','2027-06-25','2027-06-26','2027-06-27']){
    const at=Date.parse(day);
    const active=memphis.filter(r=>Date.parse(r.checked)+180*86400000>at && (!r.expiry || Date.parse(r.expiry)>at));
    assert.equal(supervisors({...input,mode:'people',unit:'220862'},at)?.total,active.length);
  }
  assert.ok(memphis.some(r=>Date.parse(r.checked)+180*86400000<=Date.parse('2027-01-02') || (r.expiry && Date.parse(r.expiry)<=Date.parse('2027-01-02'))));
});

test('guest API distinguishes an unreviewed US institution from an invalid ID',async ()=>{
  const lookup=(unit:string)=>guest(new Request('https://example.test/api/faculty-index',{
    method:'POST',body:JSON.stringify({country:'US',query:'',unit}),
  }));
  assert.ok((await (await lookup('222178')).json()).total>0);
  const result=await lookup('108269');
  assert.equal(result.status,200);
  assert.equal((await result.json()).total,0);
  assert.equal((await lookup('000000')).status,400);
});

test('award leads require opt-in and never qualify as doctoral supervision',()=>{
  const now=Date.parse('2026-12-22');
  const input={country:'US',query:''};
  const count=supervisors(input,now)!.total!;
  const expanded=supervisors({...input,grants:true,offset:count},now)!;
  assert.ok(expanded.total!>count && expanded.records.every(r=>'grant' in r && r.grant && !r.confirmed));
  assert.equal(supervisors({...input,grants:true,doctoral:true},now)?.total,201);
  assert.equal(supervisors({...input,grants:'true'},now),undefined);
  assert.equal(supervisors({...input,grants:true,country:'GB'},now),undefined);
  assert.equal(supervisors({...input,unit:'142115',doctoral:true},now)?.total,0);
  assert.equal(supervisors({...input,unit:'193900',doctoral:true},now)?.total,128);
  assert.equal(supervisors({...input,unit:'104151',doctoral:true},now)?.total,23);
  // The older roster expires independently of the Dec 31 neural science roster.
  const oldExpiry=Date.parse('2026-12-25')+180*86400000;
  const remaining=supervisors({...input,unit:'193900'},oldExpiry)!;
  assert.equal(remaining.total,81);
  assert.ok(remaining.records.every(r=>'source' in r && r.source.includes('/phd-neural-science/faculty')));
  assert.equal(supervisors({...input,unit:'193900'},Date.parse('2026-12-31')+180*86400000)?.total,0);
});

import {topicSupervisors} from '../server/faculty/supervisors';
import {queryFaculty} from '../server/faculty/query';
test('topic discovery prioritizes specific supervision evidence and respects geography and expiry',async()=>{
  const date=Date.parse('2026-12-24');
  const results=topicSupervisors('working memory and selective attention','',[],date);
  assert.equal(results[0].name,'Jan Derrfuss');
  assert.ok(results.some(p=>p.name==='Nicholas Myers'));
  assert.ok(results.every(p=>p.confirmed && !p.grant && p.name!=='Bo Sanitioso'));
  const france=topicSupervisors('autobiographical memory','',['FR'],date);
  assert.equal(france[0].name,'Pascale Piolino');
  assert.equal(france[0].connection,'topic');
  assert.ok(france.every(p=>p.country==='FR'));
  assert.deepEqual(topicSupervisors('memory','',['FR'],Date.parse('2027-07-01')),[]);
  assert.equal((await queryFaculty({mode:'topic',selected:['XX'],query:'memory',discipline:''})).status,400);
  assert.equal(topicSupervisors('minimum wage','',[],date)[0].connection,'field');
});

test('campus rosters separate doctoral advising from graduate faculty membership', () => {
  const rows = Array.from(faculty('US'));
  const ohio = rows.find(p=>p.unit==='204796' && p.name==='Amanda Agnew');
  assert.ok(ohio?.confirmed && ohio.role.includes('Category P'));
  assert.ok(!rows.some(p=>p.unit==='204796' && p.name==='Laura Boucher' && p.confirmed));
  const florida = rows.find(p=>p.unit==='134130' && p.name==='Jessica Elana Aaron');
  assert.ok(florida && !florida.confirmed && !florida.grant);
  assert.equal(florida.subjects[0][0],'Spanish and Portuguese Studies');
  assert.ok(new Set(rows.filter(p=>!p.grant && p.unit).map(p=>p.unit)).size>=688);
});

test('official doctoral mentorship stays distinct from departmental affiliation', () => {
  const rows = Array.from(faculty('US')).filter(p=>!p.grant);
  assert.ok(rows.some(p=>p.unit==='131450' && p.name==='Lori Day' && p.confirmed && p.subjects[0][0].includes('Clinical Psychology')));
  assert.ok(rows.some(p=>p.unit==='209807' && p.name==='Suresh Singh' && !p.confirmed && p.subjects[0][0]==='Computer Science'));
  assert.ok(!rows.some(p=>p.subjects.some(([,u])=>/\b(qatar|stage|stg)\./.test(new URL(u).hostname))));
});

test('Buffalo doctoral mentor roster is scoped to the PhD program and admissions cycle', () => {
  const rows = Array.from(faculty('US')).filter(p=>p.unit==='196088' && p.confirmed);
  const mentors = rows.filter(p=>p.role.includes('Fall 2027'));
  assert.equal(mentors.length,14);
  assert.equal(new Set(mentors.map(p=>p.subjects[0][0])).size,4);
  assert.ok(mentors.some(p=>p.name==='Rebecca Ashare' && p.subjects[0][0]==='Clinical Psychology'));
  assert.ok(mentors.every(p=>p.subjects[0][1].startsWith('https://arts-sciences.buffalo.edu/psychology/')));
});

test('doctoral evidence stays at the named campus and medical specialties do not imply advising', () => {
  const rows = Array.from(faculty('US')).filter(p=>!p.grant);
  const mentors = rows.filter(p=>p.unit==='190576' && p.confirmed && p.role.includes('2027–28'));
  assert.equal(mentors.length,4);
  assert.ok(mentors.some(p=>p.name==='Evelyn Behar'));
  assert.ok(rows.some(p=>p.unit==='190594' && p.name==='Evelyn Behar' && !p.confirmed));
  assert.ok(rows.some(p=>p.unit==='160755' && p.name==='Abigail E Chaffin' && !p.confirmed && p.subjects[0][0]==='Plastic Surgery'));
});

test('multi-campus mentorship lists require affiliation evidence and dissertation chairs are scoped', () => {
  const rows=Array.from(faculty('US')).filter(p=>!p.grant);
  const network=rows.filter(p=>p.subjects.some(([,u])=>u.includes('ireach.georgetown.edu')));
  assert.ok(network.length>0 && network.every(p=>p.role.includes('Georgetown University')));
  assert.ok(!rows.some(p=>p.name==='Mina Sedrak' && p.unit==='131496'));
  assert.ok(rows.some(p=>p.name==='Scott McCalla' && p.unit==='484613' && !p.confirmed && p.role.includes('dissertation chair')));
});

test('supplemental roster entries preserve evidence without claiming individual profiles or supervision',async()=>{
  const {rosterSupplement}=await import('../server/faculty/us-index');
  const seen=new Set<string>();
  for(const row of rosterSupplement()){
    const key=row.unit+'|'+row.name;
    assert.ok(!seen.has(key));
    seen.add(key);
    assert.equal(row.confirmed,false);
    assert.equal(row.profileUrl,undefined);
    assert.equal(row.grant,undefined);
    assert.match(row.role,/Professor/);
    const [field,source]=row.subjects[0];
    assert.ok(field.length>=3 && Number.isFinite(Date.parse(row.checked)));
    const url=new URL(source);
    assert.equal(url.protocol,'https:');
    assert.ok(('.'+url.hostname).endsWith('.'+schools.find(s=>s.id===row.unit)?.host));
  }
  assert.ok(seen.size>0);
});
