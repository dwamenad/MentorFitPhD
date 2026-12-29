// Run against a local MentorFit server. Use a clean guest workspace per field.
import { chromium } from 'playwright';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
const read=file=>JSON.parse(readFileSync(new URL(file,import.meta.url)));
const wave11=process.argv.includes('--wave11');
const wave10=wave11 || process.argv.includes('--wave10');
const wave9=wave10 || process.argv.includes('--wave9');
const wave8=wave9 || process.argv.includes('--wave8');
const wave7=wave8 || process.argv.includes('--wave7');
const wave6=wave7 || process.argv.includes("--wave6");
const wave5=wave6 || process.argv.includes('--wave5');
const wave4=wave5 || process.argv.includes('--wave4');
const independent=wave4 || process.argv.includes('--independent');
const fresh=independent || process.argv.includes('--fresh');
const {fields,roster}=read(wave11?'us-wave11.json':wave10?'us-wave10.json':wave9?'us-wave9.json':wave8?'us-wave8.json':wave7?'us-wave7.json':wave6?'us-wave6.json':wave5?'us-wave5.json':wave4?'us-wave4.json':independent?'us-independent.json':fresh?'us-fresh.json':'us-development.json'), extra=fresh?[]:read('us-holdout.json');
if(fresh){
 const previous=[...(wave11?read("us-wave10.json").roster.flat():[]),...(wave10?read("us-wave9.json").roster.flat():[]),...(wave9?read("us-wave8.json").roster.flat():[]),...(wave8?read("us-wave7.json").roster.flat():[]),...(wave7?read("us-wave6.json").roster.flat():[]),...(wave6?read("us-wave5.json").roster.flat():[]),...(wave5?read('us-wave4.json').roster.flat():[]),...(wave4?read('us-independent.json').roster.flat():[]),...read('us-development.json').roster.flat(),...read('us-holdout.json'),...(independent?read('us-fresh.json').roster.flat():[])];
 const all=roster.flat();
 const identity=name=>{
   const tokens=name.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().match(/[a-z]+/g);
   return tokens[0]+' '+tokens.at(-1);
 };
 if(independent && (new Set(all.map(r=>identity(r[0]))).size!==100 ||
    all.some(r=>previous.some(o=>identity(r[0])===identity(o[0]) || r[2].replace(/\/$/,'')===o[2].replace(/\/$/,'')))))
   throw Error('Repeated name or URL');
 if(fields.length!==(wave11?8:10) || roster.length!==fields.length || roster.some(l=>wave9?!l.length:l.length!==10) ||
   [0,2].some(k=>new Set(all.map(r=>r[k])).size!==100 || all.some(r=>previous.some(o=>o[k]===r[k]))))
   throw Error('Incomplete or overlapping benchmark');
}
const out=process.argv[2]||'output/benchmark/candidate';
mkdirSync(out,{recursive:true});
const browser=await chromium.launch();
const report=[];
try {
for (const [i,q] of fields.entries()) {
 const p=await browser.newPage({viewport:{width:1366,height:850}});
 await p.goto('http://127.0.0.1:'+(process.env.PORT||3311));
 await p.locator('#quick-search-country').selectOption('US');
 const input=p.locator('#quick-search-topic');
 await input.fill(q);
 const capture=async()=>p.locator('article').evaluateAll(list=>list.map(el=>({
   section:el.closest('section')?.getAttribute('aria-label'),name:el.querySelector('h2')?.innerText,school:el.querySelector('p')?.innerText,
   source:el.querySelector('a')?.href,evidence:el.querySelector('a')?.parentElement?.innerText
 })));
 const run=async cb=>{
  const [res]=await Promise.all([p.waitForResponse(r=>r.url().endsWith('/api/discover-researchers')),cb()]);
  const result=await res.json();
  if(!res.ok()||result.partial||res.request().postDataJSON().studentProfile.preferredCountries.join()!=='US')throw Error(q+' '+res.status());
  await p.getByRole('textbox',{name:'Search researchers',disabled:false}).waitFor();
  await p.getByRole('button',{name:'Search',exact:true,disabled:false}).waitFor();
  await p.evaluate(()=>document.fonts.ready);
  await p.waitForTimeout(500);
  return capture();
 };
 const initial=await run(()=>input.press('Enter'));
 const expanded=await run(()=>p.getByRole('button',{name:/Expand discovery/}).click());
 const leads=p.getByRole('checkbox',{name:/Explore additional/});
 if(await leads.isVisible())await leads.check();
 const inclusive=await capture();
 let secondPage;
 if(process.argv.includes('--second-page')){
   const next=p.getByRole('button',{name:'Next results',exact:true});
   secondPage=[];
   if(await next.isVisible() && await next.isEnabled()){
     await run(()=>next.click());
     if(await leads.isVisible())await leads.check();
     secondPage=await capture();
   }
 }
 const sample=[...roster[i],...extra.slice(i*2,i*2+2)];
 report.push({q,sample,initial,expanded,inclusive,secondPage,fresh,independent});
 writeFileSync(out+'/results.json',JSON.stringify(report,null,1));
 console.log(q,initial.length,expanded.length,inclusive.length);
 if(!fresh && i===2){
  await p.getByRole('button',{name:'Save',exact:true}).first().click();
  await p.getByRole('button',{name:'Compare',exact:true}).last().click();
  for(const width of [1366,375,320]){
   await p.setViewportSize({width,height:800});
   const header=p.locator('header.workspace-head');
   await header.screenshot({path:out+'/navigation-'+width+'.png'});
   if(await header.evaluate(e=>e.scrollWidth>e.clientWidth))throw Error('Navigation overflow');
  }
 }
 await p.close();
}
}finally{await browser.close()}
