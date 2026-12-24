import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validate } from '../tools/directory-sync';
import { header, listing } from '../server/faculty/directory';
import rows from '../server/faculty/directory.json' with {type:'json'};
import { sourceRosters } from '../server/faculty/source-rosters';

test('directory snapshot retains the original institutional identities and program links',()=>{
  const current=validate([header,...rows]).map(listing);
  const key=(name:string,school:string)=>JSON.stringify([name.trim(),school]);
  const byKey=new Map(current.map(p=>[key(p.name,p.institution),p]));
  for(const person of sourceRosters()){
    const entry=byKey.get(key(person.name,person.institution));
    assert.ok(entry,person.name);
    assert.ok(entry.subjects.length>=person.subjects.length);
  }
});
test('directory sync rejects duplicate identities, malformed sources and inflated grant claims',()=>{
  const row=rows[0];
  assert.throws(()=>validate([header,row,row]),/duplicate/);
  for (const [column,value] of [[7,'http://example.org'],[6,'2026-02-31'],[0,'=A2'],[3,'One ◆ Two']] as const){
    const copy=row.slice();copy[column]=value;
    assert.throws(()=>validate([header,copy]),/Directory row/);
  }
  const grant=rows.find(r=>r[4]==='Grant lead')!.slice();
  grant[4]='Doctoral evidence';
  assert.throws(()=>validate([header,grant]),/incompatible/);
});
