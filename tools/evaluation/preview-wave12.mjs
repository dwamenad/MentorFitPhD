// Use the same frozen sample against both protected previews. Supply a
// Vercel cookie jar via COOKIE_JAR. No credentials are written to results.
import {readFileSync,writeFileSync} from 'node:fs';
import {request} from 'playwright';
import assert from 'node:assert/strict';
const [origin,out]=process.argv.slice(2);
const url=new URL(origin);
assert.equal(url.protocol,'https:');
assert.ok(/^mentorfit-[a-z0-9]+-dwamenads-projects\.vercel\.app$/.test(url.hostname));
const rows=JSON.parse(readFileSync('tools/evaluation/us-wave12-sources.json'));
const norm=s=>s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
assert.equal(rows.length,100);
for(const key of ['name','url'])assert.equal(new Set(rows.map(row=>norm(row[key]))).size,100);
const session=await request.newContext({baseURL:url.origin});
if(process.env.COOKIE_JAR){
  const fields=readFileSync(process.env.COOKIE_JAR,'utf8').split('\n').map(line=>line.split('\t')).find(parts=>parts[5]==='_vercel_jwt');
  assert.ok(fields && fields[0].replace(/^#HttpOnly_/,'')===url.hostname);
  await session.dispose();
  var client=await request.newContext({baseURL:url.origin,storageState:{cookies:[{name:fields[5],value:fields[6],domain:url.hostname,path:'/',secure:true,httpOnly:true,sameSite:'Lax',expires:-1}],origins:[]}});
}
const api=client??session;
const scores=[],queries=new Map();
async function post(path,data){
  const start=performance.now();
  const res=await api.post('/api/'+path,{data,timeout:65000,maxRedirects:0});
  assert.equal(res.status(),200);
  return {data:await res.json(),ms:Math.round(performance.now()-start)};
}
try {
  for(const {name,school,topic} of rows){
    const same=(n,i)=>i===school && norm(n)===norm(name);
    const {data,ms}=await post('faculty-index',{country:'US',query:name});
    const exact=data.records.filter(r=>!r.grant&&!r.candidate&&same(r.name,r.institution));
    const result={name,school,topic,exact:exact.length===1,exactMs:ms,source:exact.length===1?exact[0].source:null};
    for(const mode of ['initial','expanded','scoped']){
      const studentProfile={field:'Any discipline',researchInterests:topic,preferredCountries:['US'],methods:[]};
      if(mode==='scoped')studentProfile.indexFilters={institution:school,evidence:'faculty'};
      const body={studentProfile,expanded:mode!=='initial'};
      const key=JSON.stringify(body);
      if(!queries.has(key))queries.set(key,await post('discover-researchers',body));
      const q=queries.get(key);
      result[mode]=q.data.leads.findIndex(p=>p.directory&&!p.directory.grant&&same(p.fullName,p.institution))+1;
      result[mode+'Ms']=q.ms;
    }
    scores.push(result);
    writeFileSync(out,JSON.stringify(scores,null,2));
  }
  for(const k of ['exact','initial','expanded','scoped'])console.log(k,scores.filter(r=>r[k]).length);
} finally {await api.dispose()}
