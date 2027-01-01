import {writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {campusPerson,sweepFaculty} from '../server/faculty/wide';
import {faculty} from '../server/faculty/coverage';
if(process.env.COMPILE_CAMPUS!=='1')throw Error('Set COMPILE_CAMPUS=1 to validate raw listings');
const additions=[];
for(const p of faculty('US')){
  const key=campusPerson(p.name,p.institution);
  if(sweepFaculty.get(key)===p)additions.push([key,p]);
}
if(!additions.length)throw Error('Empty additions');
writeFileSync('server/faculty/us-campus-additions.json.gz',gzipSync(JSON.stringify(additions)));
console.log(additions.length,'validated additions');
