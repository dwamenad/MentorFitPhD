import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';

const url=new URL(process.argv[2]);
const topic=process.argv[3] || 'neuroeconomics';
const targets=['Glimcher','Rangel','Camerer','Kable','Huettel','Knutson','Levy','Padoa-Schioppa','Platt','Hsu','O’Doherty','Niv','Montague','Delgado','Venkatraman','Nave'];
const normalize=s=>s.toLowerCase().replace(/[^a-z]/g,'');
const browser=await chromium.launch();
try {
  const page=await browser.newPage();
  if(process.env.PREVIEW_JAR) {
    for(const line of readFileSync(process.env.PREVIEW_JAR,'utf8').split('\n')) {
      const [domain,,,,,name,value]=line.split('\t');
      if(name==='_vercel_jwt' && domain.replace('#HttpOnly_','')===url.hostname)
        await page.context().addCookies([{name,value,url:url.origin,secure:true,httpOnly:true}]);
    }
  }
  await page.goto(url.href);
  await page.locator('#quick-search-country').selectOption('US',{timeout:10000});
  const input=page.locator('#quick-search-topic');
  await input.fill(topic);
  const visible=async label=>{
    const names=await page.locator('article h2').allTextContents();
    const found=targets.filter(t=>names.some(n=>normalize(n).endsWith(normalize(t))));
    console.log(label,names.length,topic==='neuroeconomics'?found.join(', '):names.slice(0,4));
  };
  for(const expanded of [false,true]) {
    const response=page.waitForResponse(r=>r.url().endsWith('/api/discover-researchers'),{timeout:100000});
    if(expanded) await page.getByRole('button',{name:/Expand discovery/}).click({timeout:5000});
    else await input.press('Enter');
    const r=await response;
    const data=await r.json();
    if(!r.ok()) throw Error(JSON.stringify(data));
    console.log(topic,expanded,r.request().postDataJSON().studentProfile.preferredCountries,data.discoveryMeta,data.partial);
    const records=[...data.professors,...(data.leads??[])];
    if(records.some(p=>p.countryCode!=='US')) throw Error('Country mismatch');
    if(topic==='neuroeconomics') console.log(records.filter(p=>targets.some(t=>normalize(p.fullName).endsWith(normalize(t)))).map(p=>[p.fullName,p.institution,p.publications.length,p.directory?.connection]));
    await page.waitForTimeout(1100);
    await visible('default');
    const check=page.getByRole('checkbox',{name:/Explore additional/});
    if(await check.isVisible()){
      await check.check();await visible('inclusive');await check.uncheck();
    }
    if(topic!=='neuroeconomics') break;
  }
} finally { await browser.close(); }
