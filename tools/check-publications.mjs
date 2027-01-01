import {gunzipSync} from 'node:zlib';
import {readFileSync} from 'node:fs';
const {records}=JSON.parse(gunzipSync(readFileSync('server/faculty/us-publications.json.gz')));
const now=Date.now(),valid=records.filter(r=>r.expires>now);
const countries=Object.fromEntries(Object.entries(Object.groupBy(valid,r=>r.professor.countryCode)).map(([key,v])=>[key,v.length]));
console.log(JSON.stringify({checked:new Date(now),total:records.length,valid:valid.length,countries,
  expiringWithin24Hours:valid.filter(r=>r.expires<=now+86400000).length,
  nextExpiry:valid.length?new Date(Math.min(...valid.map(r=>r.expires))):null},null,2));
if(!valid.length||valid.every(r=>r.expires<=now+86400000)){
  console.error('Refresh public author and works caches, then run npm run publications:build.');
  process.exitCode=1;
}
