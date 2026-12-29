// Measure directory lookup separately from topical discovery. Never ingest the targets.
import {readFileSync,writeFileSync} from 'node:fs';
import {supervisors} from '../../server/faculty/supervisors';
import {personKey} from '../../src/lib/appointments';

const dir=process.argv[2];
const rows=JSON.parse(readFileSync(dir+'/diagnosis.json','utf8'));
if(rows.length!==100)throw Error('Expected 100 diagnostic rows');
const matches=rows.map(({name,school}:{name:string;school:string})=>{
  const response=supervisors({includeAuthors:true,country:'US',query:name,institution:school});
  if(!response)throw Error('Invalid lookup for '+name);
  const hits=response.records.filter(row=>'institution' in row&&row.institution===school&&personKey(row.name)===personKey(name));
  const faculty=hits.filter(r=>'source' in r && !r.candidate);
  const authors=hits.filter(r=>'candidate' in r && r.candidate);
  const best=faculty.length?faculty:authors;
  return {name,school,candidateOnly:!faculty.length && authors.length===1,source:best.length===1 && 'source' in best[0]?best[0].source:null};
});
writeFileSync(dir+'/name-lookup.json',JSON.stringify(matches,null,2));
console.log('Exact name and institution',matches.filter((r:{source:string|null})=>r.source).length);
