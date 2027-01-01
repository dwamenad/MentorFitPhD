import test from 'node:test';
import assert from 'node:assert/strict';
import {evidenceLookup} from '../server/faculty/auto-research';

test('profile evidence requires a unique, current matching campus and person',()=>{
  const person={name:'Rose Gray',country:'US' as const,institution:'Example University'};
  const row:Parameters<typeof evidenceLookup>[0][number]=['US',person.institution,person.name,'https://example.edu/rose-gray','2026-06-01',['labor economics']];
  const get=evidenceLookup([row]),now=Date.parse(row[4]);
  assert.deepEqual(get(person,now)?.interests,row[5]);
  assert.equal(get(person,now-1),undefined);
  assert.equal(get(person,now+180*86400000),undefined);
  assert.equal(evidenceLookup([row,row])(person,now),undefined);
  for(const change of [{institution:'Other'},{name:'R Gray'},{profileUrl:'https://example.edu/other'}])
    assert.equal(get({...person,...change},now),undefined);
});
