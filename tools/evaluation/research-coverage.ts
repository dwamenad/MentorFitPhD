import {readFileSync} from 'node:fs';
import {faculty} from '../../server/faculty/coverage';
import {campusResearch} from '../../server/faculty/campus-research';
import {usProfiles} from '../../server/faculty/us-index';
import {supervisors} from '../../server/faculty/supervisors';
import {personKey} from '../../src/lib/appointments';

const targets=JSON.parse(readFileSync(process.argv[2],'utf8')) as {name:string;school:string}[];
const identity=(s:string,n:string)=>JSON.stringify([s,personKey(n)]);
const known=new Set([...usProfiles(true)].flatMap(r=>r.subjects.map(([s])=>identity(r.institution,r.name)+s)));
const counts:Record<string,number>={};
for(const country of ['US','AU','GB','FR','CA'])counts[country]=supervisors({country,query:''})!.total!;
const names=new Set<string>(),works=new Set<string>(),evidence=new Set<string>();
let identities=0,addedPapers=0,withPapers=0,links=0,withInterests=0,newInterest=0,newTopics=0;
for(const r of faculty()){
  if(r.grant)continue;
  const k=identity(r.institution,r.name);
  names.add(k);
  const data=campusResearch(r);
  if(!data)continue;
  evidence.add(k);
  if(data.identity){identities++;addedPapers+=data.identity.added.length}
  const additional=data.interests.filter(t=>!r.subjects.some(([f])=>f===t) && !known.has(k+t));
  if(additional.length)newInterest++;
  newTopics+=additional.length;
  if(data.interests.length)withInterests++;
  if(data.publications.length)withPapers++;
  for(const p of data.publications){works.add(p.id);links++}
}
const keys=targets.map(r=>identity(r.school,r.name));
console.log(JSON.stringify({counts,total:Object.values(counts).reduce((x,y)=>x+y,0),profiles:evidence.size,withInterests,newInterest,newTopics,withPapers,links,identities,addedPapers,distinctWorks:works.size,distinctDOIs:[...works].filter(x=>x.startsWith("https://doi.org/")).length,targets:keys.length,represented:keys.filter(k=>names.has(k)).length,enrichedTargets:keys.filter(k=>evidence.has(k)).length},null,2));
