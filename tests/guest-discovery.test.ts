import assert from 'node:assert/strict';
import {test} from 'node:test';
import {fetch as search} from '../api/discover-researchers';

test('guest topic searches are local, including expansion and empty results',async t=>{
  const network=t.mock.method(globalThis,'fetch',async()=>{throw Error('Network unavailable')});
  const request=(body:string,method='POST')=>search(new Request('https://localhost/api/discover-researchers',{method,body:method==='POST'?body:undefined}));
  for(const [body,code] of [['{}',400],['x'.repeat(12001),413],['{',400]] as const) assert.equal((await request(body)).status,code);
  assert.equal((await request('','GET')).status,405);
  const run=async(researchInterests:string,expanded=false,doctoralOnly=false)=> (await request(JSON.stringify({
    expanded,studentProfile:{researchInterests,field:'Any discipline',preferredCountries:['US'],doctoralOnly}
  }))).json();
  const first=await run('psychology');
  const more=await run('psychology',true);
  assert.equal(first.discoveryMeta.queryCount,0);
  assert.equal(first.discoveryMeta.sources[1].status,first.leads.some((p:{candidateEvidence?:string})=>p.candidateEvidence)?'success':'skipped');
  assert.ok(first.leads.length && more.leads.length>first.leads.length);
  for(const p of more.leads) {
    assert.equal(p.countryCode,'US');
    if(p.candidateEvidence){
      assert.ok(!p.directory && p.publications.length);
      assert.match(p.id,/^openalex-a[0-9]+$/);
      continue;
    }
    assert.deepEqual(p.publications,p.directory.research?.publications ?? []);
    if(p.publications.length){
      assert.ok(!p.directory.grant);
      assert.match(p.directory.research.source,/^https:\/\//);
      for(const work of p.publications){
        if(work.id.startsWith('https://openalex.org/')){
          assert.match(work.id,/^https:\/\/openalex\.org\/W\d+$/);
          assert.ok(p.directory.research.identity?.added.includes(work.title));
        }else assert.match(work.id,/^https:\/\/doi\.org\/10\./);
      }
    }
    assert.match(p.directory.source,/^https:/);
  }
  for(const p of (await run('psychology',true,true)).leads) assert.ok(p.directory.confirmed && !p.directory.grant);
  assert.deepEqual((await run('zzzzzzunknown')).leads,[]);
  assert.equal(network.mock.callCount(),0);
});
