import schools from '../server/faculty/us-schools.json' with {type:'json'};
const units=new Map(schools.map(s=>[s.id,s]));
import {readFileSync,writeFileSync,mkdirSync,existsSync,renameSync} from 'node:fs';
import {gunzipSync,gzipSync} from 'node:zlib';
import {DatabaseSync} from 'node:sqlite';
import {identityIssue} from '../src/lib/faculty-identity.js';
const apply=process.argv.includes('--clean');
const dir='server/faculty/';
const audit='.cache/identity-'+Date.now();
mkdirSync(audit,{recursive:true});
const totals:Record<string,{checked:number;excluded:number}>={};
const rejects:unknown[]=[];
function review(source:string,name:string,url?:string,school?:string,field?:string,host?:string){
  const n=totals[source]??={checked:0,excluded:0};
  n.checked++;
  const reason=identityIssue(name,url,school,field,host);
  if(reason){n.excluded++;rejects.push({source,name,url,reason})}
  return !reason;
}
for(const file of ['directory','profile-subjects','research-profiles','us-people','us-index','us-rosters','us-profiles','us-departments','us-supplement','us-candidates','us-publications','local-papers']){
  const packed=file.startsWith('us-')&&file!=='us-people'||file==='local-papers';
  const path=file==='local-papers'?'.data/mentorfit/publication-index.json.gz':dir+file+'.json'+(packed?'.gz':'');
  if(!existsSync(path)&&file==='local-papers')continue;
  const bytes=readFileSync(path);
  let data=JSON.parse((packed?gunzipSync(bytes):bytes).toString());
  const before=rejects.length;
  if(data.people){
    data.people=data.people.filter((r:string[])=>review(file,r[1],undefined,undefined,r[3]));
    if(data.investigators)data.investigators=data.investigators.filter((r:string[])=>review('investigators',r[1]));
  }else if(data.records){
    data.records=data.records.filter(({professor:p}:{professor:{fullName:string;institution:string}})=>review(file,p.fullName,undefined,p.institution));
  }else if(file==='us-people')data=data.filter((r:{name:string})=>review(file,r.name));
  else data=data.filter((r:string[])=>packed?review(file,r[1],file==='us-departments'?r[5]:undefined,file==='us-candidates'?r[2]:units.get(r[0])?.name,['us-departments','us-supplement'].includes(file)?r[3]:undefined,units.get(r[0])?.host):review(file,r[0],undefined,r[1],r[3]));
  if(apply&&packed&&file!=='local-papers'&&rejects.length>before){
    if(!data.length&&!data.people?.length&&!data.records?.length)throw Error('Empty index');
    writeFileSync(audit+'/'+file+'.gz',bytes);
    writeFileSync(path+'.tmp',gzipSync(JSON.stringify(data),{level:9}));
    renameSync(path+'.tmp',path);
  }
}
if(existsSync('.data/faculty/capes.sqlite')){
 const db=new DatabaseSync('.data/faculty/capes.sqlite',{readOnly:true});
 for(const r of db.prepare('SELECT data FROM profile').iterate())review('CAPES',JSON.parse(String(r.data)).name);
 db.close();
}
console.table(totals);
writeFileSync(audit+'/rejections.json',JSON.stringify(rejects,null,2));
writeFileSync(audit+'/counts.json',JSON.stringify(totals,null,2));
console.log(audit);
if(!apply&&rejects.length)process.exitCode=1;
