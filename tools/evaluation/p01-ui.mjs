import {chromium} from 'playwright';
import {directoryDiscovery} from '../../server/faculty/research.ts';
import fs from 'node:fs';
const queries=['visual attention','behavioral economics','organic chemistry','language development','robotics','sleep disorders','social cognition','computational biology','environmental policy','quantum optics','working memory','physical chemistry','neuroeconomics','machine learning','clinical psychology','cognitive neuroscience'];
const b=await chromium.launch(),out=[];
try{for(let q of queries){
 const page=await b.newPage({viewport:{width:375,height:812}});
 let a,ms,profile;
 await page.route('**/*',async r=>{
 const u=new URL(r.request().url());
 if(u.pathname==='/api/discover-researchers'){
 profile=r.request().postDataJSON().studentProfile;
 const t=performance.now();a=directoryDiscovery(profile,false);ms=performance.now()-t;
 return r.fulfill({json:a})}
 const file=(process.env.TEST_DIST||'dist')+(u.pathname==='/'?'/index.html':u.pathname);
 return u.host==='localhost'&&fs.existsSync(file)?r.fulfill({path:file}):r.fulfill({status:404,json:{}})
 });
 await page.goto('http://localhost/');
 const f=page.getByRole('form',{name:'Quick advisor search'});
 await f.getByRole('textbox').fill(q);await f.getByLabel('Country').selectOption('US');await f.getByRole('textbox').press('Enter');
 await page.waitForSelector('article',{timeout:25000}).catch(()=>{});
 const shown=await page.locator('article h2').allTextContents(),faculty=a.leads.filter(p=>p.directory&&!p.directory.grant).map(p=>p.fullName);
 const ids=await page.locator('article').evaluateAll(els=>els.map(e=>e.getAttribute('aria-labelledby')?.slice('advisor-'.length)));
 const facultyIds=a.leads.filter(p=>p.directory&&!p.directory.grant).map(p=>p.id);
 const subset=ids.filter(id=>facultyIds.includes(id));
 out.push({q,ms,overflow:await page.evaluate(()=>document.documentElement.scrollWidth>375),server:faculty,shown,ids,facultyIds,ordered:!!subset.length&&subset.every((n,i)=>!i||facultyIds.indexOf(n)>=facultyIds.indexOf(subset[i-1])),sample:await page.locator('article').evaluateAll(els=>els.slice(0,5).map(e=>e.innerText.slice(0,450))),doctoral:directoryDiscovery({...profile,doctoralOnly:true},false).discoveryMeta.poolSize});
 fs.writeFileSync(process.argv[2],JSON.stringify(out,null,2));await page.close()
}}finally{await b.close()}
