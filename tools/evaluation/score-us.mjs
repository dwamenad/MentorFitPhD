import {readFileSync,writeFileSync} from 'node:fs';
const dir=process.argv[2]||'output/benchmark/candidate';
const report=JSON.parse(readFileSync(dir+'/results.json'));
const schools=JSON.parse(readFileSync('server/faculty/us-schools.json'));
const aliases={wustl:'179867',indiana:'151351',mssm:'193405',mit:'166683',rutgers:'186380',umn:'174066',uw:'236948',chicagobooth:'144050',asu:'104151',uh:'225511'};
const norm=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const keys=['initial','expanded','inclusive'];
const out=[['Field','Cohort','Name','Institution','University profile','Default rank','Expanded rank','With leads rank','Matched source']];
if(report.every(row=>Array.isArray(row.secondPage))){
 keys.push('secondPage');
 out[0].splice(-1,0,'Second page rank with leads');
}
if(report.length!==10 && !(report.length===8 && report.flatMap(r=>r.sample).length===100))throw Error('Incomplete search run');
for(const {q,sample,fresh,independent,...result} of report){
 const totals=[keys.map(()=>0),keys.map(()=>0)];
 sample.forEach(([name,d,url],i)=>{
 const university=d==='berklee'?'Berklee College of Music':name==='Scott Lowe'?'Weill Medical College of Cornell University':d==='wooster'?'College of Wooster':schools.find(s=>aliases[d]?s.id===aliases[d]:s.host===d+'.edu')?.name;
 if(!university)throw Error(name);
 const schoolNames=[university,...(d==='vt'?['Virginia Tech']:[]),...(d==='berkeley'?['University of California, Berkeley']:[])].map(norm);
 const matches=x=>{const n=norm(x.name),a=norm(name).split(' '),b=n.split(' ');return n===norm(name)|| (a.at(-1)===b.at(-1)&&a.every(t=>b.includes(t))&&(a[0]===b[0]||b[0].length===1))};
 let source='';
 const ranks=keys.map((key,k)=>{
 const candidates=result[key].filter(matches);
 const ok=candidates.filter(x=>schoolNames.includes(norm(x.school.split(' · ')[0]))&&x.source?.startsWith('https://'));
 if(ok.length!==candidates.length||ok.length>1) console.log('Inspect',name,key,candidates.map(x=>x.school));
 if(ok.length!==1)return '';
 const hit=ok[0];source=hit.source;
 totals[+(!fresh && i>=10)][k]++;
 return result[key].indexOf(hit)+1;
 });
 out.push([q,independent?'Independent':fresh?'Fresh':i>=10?'Holdout':'Development',name,university,url,...ranks,source]);
 });
 console.log(q,...(fresh ? totals.slice(0,1) : totals));
}
writeFileSync(dir+'/scores.csv',out.map(row=>row.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(',')).join('\n')+'\n');
