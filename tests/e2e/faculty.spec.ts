import { test, expect, type Page } from '@playwright/test';

async function findSchool(page:Page, country:string, school:string) {
  await page.goto('/');
  await page.locator('#quick-search-country').selectOption(country);
  const query=page.locator('#quick-search-topic');
  await query.fill(school);
  await query.press('Enter');
  await expect(page.getByLabel('Search researchers')).toHaveValue(school);
  await expect(page.getByRole('article').first()).toContainText(school);
  return page.getByRole('article');
}

test('faculty paging preserves the country and shortlist without inventing research interests',async ({page})=>{
  await page.setViewportSize({width:375,height:845});
  const cards=await findSchool(page,'CA','University of British Columbia');
  await expect(cards).toHaveCount(10);
  const first=await cards.first().getByRole('heading').innerText();
  await cards.first().getByRole('button',{name:'Save',exact:true}).click();
  await page.getByRole('button',{name:'More matches'}).click();
  await expect(cards.filter({hasText:first})).toHaveCount(0);
  await expect(cards).toHaveCount(10);
  await expect(page.getByLabel('Country')).toHaveValue('CA');
  await page.getByRole('button',{name:'Previous matches'}).click();
  await expect(cards.first()).toContainText(first);
  await expect(cards.first().getByRole('button',{name:'Saved',exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(375);
  await page.getByRole('button',{name:'Research brief',exact:true}).click();
  await expect(page.getByLabel('Research interests')).toHaveValue('');
});

test('doctoral filtering distinguishes faculty roles and handles zero results',async ({page})=>{
  const cards=await findSchool(page,'AU','University of Queensland');
  await expect(cards.first()).toContainText('Supervision unverified');
  const doctoral=page.getByRole('button',{name:'Doctoral advisors'});
  await doctoral.click();
  await expect(doctoral).toHaveAttribute('aria-pressed','true');
  await expect(cards).toHaveCount(0);
  await doctoral.click();
  await expect(cards).toHaveCount(10);
});

test('institution search scopes faculty to the selected campus and links its evidence',async ({page,request})=>{
  const schools=await request.post('/api/faculty-index',{maxRetries:1,data:{mode:'schools',country:'US',query:'',institution:'126775'}});
  const {records}=await schools.json();
  expect(records).toHaveLength(1);
  expect(records[0].name).toContain('Colorado School of Mines');
  const cards=await findSchool(page,'US',records[0].name);
  await expect(cards).toHaveCount(10);
  await expect(cards.filter({hasText:records[0].name})).toHaveCount(10);
  await cards.first().getByRole('button',{name:'View profile'}).click();
  await expect(page.locator('main a').filter({hasText:/checked/}).first()).toHaveAttribute('href',/^https:/);
});

test('grant-only records never become doctoral advisors or faculty suggestions', async ({request})=>{
  const lookup=async(mode:string,doctoral:boolean,grants:boolean)=>{
    const response=await request.post('/api/faculty-index',{maxRetries:1,data:{mode,country:'US',query:'Alabama Birmingham',institution:'',doctoral,grants}});
    expect(response.ok()).toBeTruthy();
    return (await response.json()).records;
  };
  const listed=await lookup('people',false,false);
  expect(listed.length).toBeGreaterThan(0);
  expect(listed.every((r:{grant?:boolean;confirmed:boolean})=>!r.grant && !r.confirmed)).toBeTruthy();
  const campus=await request.post('/api/faculty-index',{maxRetries:1,data:{mode:'people',country:'US',query:'',unit:'100663'}});
  const projects=await request.post('/api/faculty-index',{maxRetries:1,data:{mode:'people',country:'US',query:'',unit:'100663',grants:true,offset:(await campus.json()).total}});
  expect((await projects.json()).records).toContainEqual(expect.objectContaining({grant:true,confirmed:false}));
  expect(await lookup('people',true,true)).toEqual([]);
  expect((await lookup('suggest',false,false)).every((r:{grant:boolean})=>!r.grant)).toBeTruthy();
});
