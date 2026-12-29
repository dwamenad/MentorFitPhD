// Use a local guest server with the real directory, not the API test fixtures.
import {chromium} from 'playwright';
import {expect} from '@playwright/test';
const browser=await chromium.launch();
try{
 for(const width of [375,1366]){
  const page=await browser.newPage({viewport:{width,height:844}});
  page.setDefaultTimeout(10000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:'+(process.env.PORT||3379));
  await page.locator('#quick-search-country').selectOption('US');
  const query=page.locator('#quick-search-topic');
  const btn=(name)=>page.getByRole('button',{name,exact:typeof name==='string'});
  const cards=page.getByRole('article');
  await query.fill('AI');
  await query.press('Enter');
  await expect(page.getByText('artificial intelligence',{exact:true}).first()).toBeVisible();
  await expect(cards.first()).toBeVisible();
  await expect(cards.first()).not.toContainText('Ai Yamamoto');
  const original=await cards.first().getByRole('heading').innerText();
  await cards.first().getByRole('button',{name:'Save',exact:true}).click();
  await page.getByText(/^Saved searches/).click();
  await btn('Save current search').click();
  await expect(btn('Current search saved')).toBeVisible();
  await page.route('**/api/discover-researchers',route=>route.request().postDataJSON().publications
     ?route.fulfill({status:429,json:{error:'Rate limit'}}):route.continue());
  await btn('Search publications on OpenAlex').click();
  await expect(page.getByText(/Publication search reached/)).toBeVisible();
  await expect(cards.first()).toContainText(original);
  await btn(/^Expand discovery/).click();
  await btn('Next results').click();
  await expect(page.getByText(/Page 2 of /)).toBeVisible();
  await btn('Previous results').click();
  await expect(page.getByText(/Page 1 of /)).toBeVisible();
  await btn(/^Shortlist 1/).click();
  await page.getByText(/Manage application ·/).first().click();
  await page.getByLabel('Follow up on').fill('2028-02-02');
  await page.getByText(/^Application overview/).click();
  await expect(page.getByText('2028-02-02',{exact:true})).toBeVisible();
  const calendar=page.waitForEvent('download');
  await btn('Download dates for my calendar').click();
  expect((await calendar).suggestedFilename()).toEqual('mentorfit-dates.ics');
  await btn('Discover').click();
  const input=page.getByLabel('Search researchers');
  await input.fill('I want to study how social media affects adolescent mental health');
  await input.press('Enter');
  await btn('adolescent mental health').click();
  await expect(input).toHaveValue('adolescent mental health');
  await expect(btn('Search')).toBeEnabled();
  await page.getByText('Find similar advisors',{exact:true}).first().click();
  const option=page.locator('article details[open] button').first();
  const topic=await option.innerText();
  await option.click();
  await expect(input).toHaveValue(topic);
  await expect(btn('Search')).toBeEnabled();
  await page.reload();
  await page.getByText(/^Saved searches/).click();
  await btn(/^AI US/).click();
  await expect(input).toHaveValue('AI');
  await expect(btn('Search')).toBeEnabled();
  await expect(btn(/^Shortlist 1/)).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  expect(errors).toEqual([]);
  console.log(width,'passed');
  await page.close();
 }
}finally{await browser.close()}
