import {readFileSync,writeFileSync} from 'node:fs';
import {directoryDiscovery} from '../../server/faculty/research';
import {candidates} from '../../server/faculty/candidates';
import {personKey,campusKey} from '../../src/lib/appointments';
import type {StudentProfile} from '../../src/types';
const [file,out]=process.argv.slice(2);
const targets=JSON.parse(readFileSync(file,'utf8')) as {name:string;school:string;topic:string}[];
const all=candidates({});
const id=(name:string,school:string)=>personKey(name)+'|'+campusKey(school);
const authors=new Set(all.map(p=>id(p.name,p.institution)));
const queries=new Map<string,ReturnType<typeof directoryDiscovery>>();
const rows=targets.map(({name,school,topic})=>{
  function rank(expanded:boolean){
    const key=topic+expanded;
    if(!queries.has(key))queries.set(key,directoryDiscovery({field:'Any discipline',researchInterests:topic,preferredCountries:['US'],methods:[]} as StudentProfile,expanded));
    return 1+queries.get(key)!.leads.findIndex(p=>!p.directory?.grant && id(p.fullName,p.institution)===id(name,school));
  }
  return {name,school,topic,author:authors.has(id(name,school)),default:rank(false),expanded:rank(true)};
});
const summary={authors:all.length,withPapers:all.filter(p=>p.candidate!.publications.length).length,authorHits:rows.filter(r=>r.author).length,initial:rows.filter(r=>r.default).length,expanded:rows.filter(r=>r.expanded).length};
console.log(summary);
writeFileSync(out,JSON.stringify({summary,rows},null,2));
