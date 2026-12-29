// Run from the app root with node --import tsx tools/evaluation/diagnose-us.ts <fresh run dir>
import {readFileSync,writeFileSync} from 'node:fs';
import {faculty} from '../../server/faculty/coverage';
import {usProfiles,usProjects} from '../../server/faculty/us-index';
import {listing} from '../../server/faculty/directory';
import descriptions from '../../server/faculty/profile-subjects.json' with {type:'json'};
import schools from '../../server/faculty/us-schools.json' with {type:'json'};
import {researchListings} from '../../server/faculty/research';
import {personKey} from '../../src/lib/appointments';
import type {StudentProfile} from '../../src/types';

const dir=process.argv[2];
const runs=JSON.parse(readFileSync(dir+'/results.json','utf8'));
if(![8,10].includes(runs.length) || runs.some(r=>!r.fresh || !r.sample.length) || runs.flatMap(r=>r.sample).length!==100) throw Error('Expected a full fresh run');
const aliases:Record<string,string>={wustl:'179867',indiana:'151351',mssm:'193405',mit:'166683',rutgers:'186380',umn:'174066',uw:'236948',chicagobooth:'144050',asu:'104151',uh:'225511'};
const records=[...faculty('US'),...usProfiles(true),...usProjects(),...descriptions.map(listing)];
const rows=runs.flatMap(run=>{
  const profile={field:'Any discipline',researchInterests:run.q,methods:[],preferredCountries:['US']} as StudentProfile;
  let ranked:{name:string;unit?:string;institution:string;connection?:string}[]=[];
  const selected=researchListings(profile,true,all=>{ranked=[...all]},0,true);
  return run.sample.map(([name,domain]:string[])=>{
    const campus=schools.find(s=>aliases[domain]?s.id===aliases[domain]:s.host===domain+'.edu');
    const school=domain==='berklee'?'Berklee College of Music':name==='Scott Lowe'?'Weill Medical College of Cornell University':campus?.name;
    if(!school) throw Error(name);
    const words=personKey(name).split(' ');
    const matches=(n:string)=>{
      const parts=personKey(n).split(' ');
      return parts.at(-1)===words.at(-1) && words.every(w=>parts.includes(w)) && (parts[0]===words[0] || parts[0].length===1);
    };
    const same=(x:{name:string;institution:string;unit?:string})=>
      (x.institution===school || (school===campus?.name && campus && x.unit===campus.id)) && matches(x.name);
    const found=records.filter(same);
    const rank=ranked.findIndex(same);
    const rendered=['initial','expanded','inclusive'].map(k=>run[k].findIndex(x=>matches(x.name)&&x.school.split(' · ')[0]===school)+1);
    const stage=rendered[0]?'default':rendered[1]?'expanded':rendered[2]?'additional leads':
      selected.some(x=>same({name:x.fullName,institution:x.institution,unit:(x.directory as {unit?:string}|undefined)?.unit}))?'display':
      rank>=0?'cutoff':found.length?'no eligible topic match':'missing';
    return {name,school,topic:run.q,stage,rank:rank+1,connection:ranked[rank]?.connection,rendered,
      coverage:found.some(x=>!x.grant)?'faculty':found.length?'project only':'missing',
      evidence:found.map(x=>({name:x.name,role:x.role,subjects:x.subjects}))};
  });
});
writeFileSync(dir+'/diagnosis.json',JSON.stringify(rows,null,2));
for(const key of ['stage','coverage'])console.log(key,rows.reduce((a,r)=>{a[r[key]]=(a[r[key]]||0)+1;return a},{}));
