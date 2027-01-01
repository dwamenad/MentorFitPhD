import test from 'node:test';
import assert from 'node:assert/strict';
import {focusBonus,parentLabels,supportBonus} from '../server/faculty/national-rank';
test('compact, field-aligned evidence beats passing mentions',()=>{
  const term='language acquisition',parents=parentLabels(term);
  assert(focusBonus(' language acquisition ',term,'linguistics',parents)>
    focusBonus(' '+ 'context '.repeat(28)+term+' ',term,'medicine',parents));
  assert.deepEqual(parentLabels('unrecognized subject'),[]);
  assert.deepEqual(parentLabels('history'),[]);
});
test('duplicate and very numerous works cannot inflate support',()=>{
  assert.equal(supportBonus(new Set(['paper','paper'])),0);
  assert(supportBonus(new Set(['one','two']))>0);
  assert.equal(supportBonus(new Set(Array.from({length:50},(_,i)=>String(i)))),27);
});
import {personalBonus} from '../server/faculty/national-rank';
test('query-specific interests outrank a single title and absent evidence adds nothing',()=>{
  assert.equal(personalBonus(false,false),0);
  assert(personalBonus(true,false)>personalBonus(false,true));
  assert(personalBonus(false,true)>0);
});
