import test from 'node:test';
import assert from 'node:assert/strict';
import {terms} from '../src/lib/research-intent';
import {compactTopic} from '../server/faculty/topic-forms';

test('topic forms accept nearby spelling and number variants in either direction',()=>{
  for(const [a,b] of [['tumour models','tumor models'],['network theory','theories of network'],
    ['travel modelling','travel modeling'],['language processes','language process']]){
    assert(compactTopic(terms(a),[b.split(' ')]));
    assert(compactTopic(terms(b),[a.split(' ')]));
  }
});
test('variants require shared wording and stay within a single short evidence span',()=>{
  for(const parts of [['network','models'],['network analysis and intervention with diagnostic models'],
    ['networking models'],['networks models'],['network modelling']]){
    assert(!compactTopic(['network','model'],parts.map(s=>s.split(' '))));
  }
  assert(!compactTopic(['plant','species'],[['plant','specy']]));
  assert(!compactTopic(['model'],[['models']]));
});
