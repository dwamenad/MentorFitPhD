import test from 'node:test';
import assert from 'node:assert/strict';
import {departmentEvidence} from '../server/faculty/us-index';
import {directoryMatch} from '../server/faculty/supervisors';

test('department additions retain official sources without claiming doctoral status',()=>{
  const additions=Array.from(departmentEvidence());
  assert.ok(additions.length>0);
  const seen=new Set<string>();
  for(const p of additions){
    const key=p.unit+'|'+p.name.toLowerCase();
    assert.ok(!seen.has(key),key);
    seen.add(key);
    assert.ok(!p.confirmed && !p.grant);
    assert.equal(new URL(p.subjects[0][1]).protocol,'https:');
    assert.ok(Number.isFinite(Date.parse(p.checked)));
  }
  const p=additions.find(x=>!x.profileUrl)!;
  assert.ok(directoryMatch(p.name,p.institution,'US',p.subjects[0][1]));
});
