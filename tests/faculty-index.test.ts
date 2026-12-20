import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { Roster, populate, parseSearch, search } from '../server/faculty/index';
import { fetch as guest } from '../api/faculty-index';

import { supervisors } from '../server/faculty/supervisors';
import { rosters } from '../server/faculty/rosters';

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
  const now=Date.parse('2026-12-20');
  for (const [country,count,host] of [
    ['US',21,'hsc.wvu.edu'], ['CA',72,'telfer.uottawa.ca'],
    ['GB',23,'www.psychol.cam.ac.uk'], ['AU',59,'www.utas.edu.au'],
  ] as const) {
    const names=new Set<string>();
    for(let offset=0;offset<count;offset+=10){
      const page=supervisors({country,query:'',offset},now)!;
      assert.equal(page.profiles,count);
      assert.equal(page.more,offset+10<count);
      for(const record of page.records){
        assert.ok('source' in record && record.country===country && record.field);
        assert.equal(new URL(record.source).origin,'https://'+host);
        names.add(record.name);
      }
    }
    assert.equal(names.size,count);
  }
  assert.equal(supervisors({country:'GB',query:'denes szuc'},now)?.records[0]?.name,'Dénes Szücs');
  assert.equal(supervisors({country:'CA',query:'finance',institution:'uottawa'},now)?.records.filter(r=>r.name==='Kaouthar Lajili').length,1);
  assert.equal(supervisors({country:'US',query:'Brundage'},now)?.records.length,0);
  assert.equal(supervisors({country:'AU',query:'',institution:'WVU'},now)?.records.length,0);
  assert.equal(supervisors({country:'GB',query:''},now+180*86400000)?.profiles,0);
  assert.equal(supervisors({country:'GB',query:''},now-1)?.profiles,0);
  for(const country of ['UK','__proto__',null,[]]) assert.equal(supervisors({country,query:''}),undefined);
  for(const row of rosters) assert.ok(Date.parse(row.checked)<=now);
});
