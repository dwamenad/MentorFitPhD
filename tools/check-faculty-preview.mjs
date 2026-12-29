import {chromium} from 'playwright';
import {identityIssue} from '../src/lib/faculty-identity.ts';
import assert from 'node:assert/strict';
const browser=await chromium.launch();
try {
 const context=await browser.newContext();
 const page=await context.newPage();
 const url=process.env.PREVIEW;
 await page.goto(url);
 const base=new URL(url).origin;
 await page.locator('#quick-search-topic').waitFor();
 const terms=['Computer Science','Psychology','Data Science','Machine Learning','Artificial Intelligence','Public Health','Electrical Engineering','Political Science','Mathematical Sciences','Biology','Chemistry','Physics','Economics','Neuroscience','Education','Social Work','Clinical Psychology','Business','History','Nursing'];
 for(const term of terms){
   await page.evaluate(()=>localStorage.clear());
   await page.goto(base);
   const input=page.locator('#quick-search-topic');
   await input.fill(term);
   const response=page.waitForResponse(r=>r.url().includes('/api/discover-researchers'));
   await input.press('Enter');
   const r=await response;
   assert.ok(r.ok(),term+' '+r.status());
   await page.locator('article h2').first().waitFor({timeout:10000});
   const names=await page.locator('article h2').allTextContents();
   assert.ok(!page.url().includes('#researcher'));
   for(const name of names)assert.equal(identityIssue(name),undefined,term+' '+name);
   const text=await page.locator('main').innerText();
   console.log(JSON.stringify({term,rows:names.length,first:names[0],related:text.includes('No direct directory matches'),listed:await page.locator('article').filter({hasText:'Verified faculty listing'}).count()}));
 }
}finally{await browser.close()}
