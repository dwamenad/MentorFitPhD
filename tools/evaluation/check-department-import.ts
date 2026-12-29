// Smoke test only. This sample is drawn from the import itself, never the holdout.
import {readFileSync,writeFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {supervisors} from '../../server/faculty/supervisors';
import {personKey} from '../../src/lib/appointments';

type Row=[string,string,string,string,string,string,string];
const read=(file:string):Row[]=>JSON.parse(gunzipSync(readFileSync(file)).toString());
const id=(r:Row)=>r[0]+'|'+personKey(r[1]);
const before=read(process.argv[2]);
const old=new Set(before.map(id));
const after=read('server/faculty/us-departments.json.gz');
const additions=after.filter(row=>!old.has(id(row)));
const order=(r:Row)=>createHash('sha256').update(r[5]).digest('hex');
const sample=new Map<string,Row>();
for(const row of additions.sort((a,b)=>order(a).localeCompare(order(b))))sample.set(row[0],row);
const checked=[...sample.values()].map(([unit,name,role,field,directory,profile])=>{
  const result=supervisors({country:'US',unit,query:name});
  const found=result?.records.some(p=>'source' in p && p.source===directory && personKey(p.name)===personKey(name));
  return {unit,name,role,field,directory,profile,found:!!found};
});
console.log('Imported campus checks',checked.filter(c=>c.found).length,checked.length);
writeFileSync(process.argv[3],JSON.stringify(checked,null,2));
