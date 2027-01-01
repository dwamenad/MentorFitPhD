import test from 'node:test';
import assert from 'node:assert/strict';
import {wideListings} from '../server/faculty/wide';
test('wide discovery requires current campus sources and preserves unverified eligibility',()=>{
  const now=Date.parse('2026-12-30');
  const row=['100706','Casey Snow','Professor','Physics','https://www.uah.edu/faculty/','2026-12-30'] as const;
  const records=wideListings([[...row],[...row]],now);
  assert.equal(records.size,1);
  assert.equal([...records.values()][0].confirmed,false);
  for(const change of [{4:'https://stage.uah.edu/faculty/'},{4:'https://www.uah.edu.example.org/faculty/'},{2:'Professor Emeritus'},{5:'2025-01-01'},{5:'2027-01-01'}]){
    assert.equal(wideListings([Object.assign([...row] as Parameters<typeof wideListings>[0][number],change)],now).size,0);
  }
});
