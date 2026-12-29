import {chromium} from 'playwright';
import {mkdirSync,writeFileSync} from 'node:fs';
mkdirSync('.cache/us',{recursive:true});
const browser=await chromium.launch();
try {

 for(const year of process.argv.slice(2)){
   const page=await browser.newPage();
   await page.goto("https://www.nsf.gov/awardsearch/download-awards");
   if(!/^20\d\d$/.test(year)) throw Error('Expected fiscal year');
   const pending=page.waitForRequest(r=>r.url().includes('/'+year+'.zip?'));
   await page.route('**/'+year+'.zip?*',route=>route.abort());
   await page.getByText(new RegExp(year+' - ')).first().click();
   const url=(await pending).url();
   if(!url || new URL(url).hostname!=='nsf-01-prod-edw-awardsearch.s3.amazonaws.com') throw Error('Inspect download link');
   const r=await fetch(url);
   if(!r.ok) throw Error(String(r.status));
   writeFileSync('.cache/us/nsf'+year+'.zip',new Uint8Array(await r.arrayBuffer()));
   await page.close();
   console.log(year);
 }
}finally{await browser.close()}
