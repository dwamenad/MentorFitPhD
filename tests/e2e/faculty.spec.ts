import { test, expect } from '@playwright/test';
import { existsSync } from 'node:fs';
import { indexFile } from '../../server/faculty/location';

test('inline advanced discovery filters support paging without creating a profile',async ({page})=>{
  await page.setViewportSize({width:375,height:845});
  const button = page.getByRole('button',{name:/Browse faculty directory/});
  await page.route('**/api/auth/me',r=>r.fulfill({json:{user:null,workspace:null,authConfig:{accountsEnabled:false,facultyIndex:true,brazilIndex:true}}}));
  const offsets:number[]=[];
  await page.route('**/api/faculty-index',r=>{
    const body=r.request().postDataJSON();
    if (body.country==='US') return r.fulfill({json:{records:[],more:false,total:0,profiles:0}});
    offsets.push(body.offset);
    expect(body).toMatchObject({query:'psicologia',institution:'USP',doctoral:true,historical:false});
    return r.fulfill({json:{profiles:110000,latest:85000,more:body.offset===0,records:Array.from({length:10},(_,i)=>({
      name:'Fixture '+(i+body.offset),year:2024,appointments:[{institution:'Fixture University',acronym:'USP',program:'Psicologia',field:'Education',role:'Permanent',doctoral:true}],
    }))}});
  });
  await page.goto('/');
  await button.click();
  const dialog=page.getByRole('region',{name:'Faculty directory'});
  await dialog.getByLabel("Country").selectOption("BR");
  await dialog.getByLabel(/Name or field/).fill('psicologia');
  await dialog.getByLabel(/University or acronym/).fill('USP');
  await dialog.getByLabel('Doctoral programs only').check();
  await dialog.getByRole('button',{name:'Search faculty'}).click();
  await expect(dialog.getByText('Fixture 0',{exact:true})).toBeVisible();
  await expect(dialog.getByText(/last listed 2024/).first()).toBeVisible();
  await dialog.getByRole('button',{name:'Next'}).click();
  await expect(dialog.getByText('Fixture 10',{exact:true})).toBeVisible();
  expect(await dialog.evaluate(d=>d.scrollWidth-d.clientWidth)).toBe(0);
  await dialog.getByRole('button',{name:'Previous'}).click();
  await expect(dialog.getByText('Fixture 0',{exact:true})).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(button).toBeFocused();
  expect(offsets).toEqual([0,10,0]);
  expect(await page.evaluate(()=>localStorage.getItem('mentorfit.student-profile'))).toBeNull();
});

test('supervisor rosters work independently of the optional Brazil artifact', async ({page})=>{
  await page.goto('/');
  await page.getByRole('button',{name:'Try an example'}).waitFor();
  const button=page.getByRole('button',{name:/Browse faculty directory/});
  if (process.env.FACULTY_INDEX_ENABLED==='false') {
    await expect(button).toHaveCount(0);
    return;
  }
  await button.click();
  const country = page.getByRole('combobox',{name:'Country',exact:true});
  for (const [code,role] of [['US','eligible to direct'],['CA','Full supervisory privileges'],['GB','University-listed PhD supervisor'],['AU','Primary PhD project supervisor']]) {
    await country.selectOption(code);

    const cards=page.getByRole('region',{name:'Faculty directory'}).getByRole('article');
    await expect(cards).toHaveCount(10);
    await expect(cards.first()).toContainText(role);
    await expect(cards.first().getByRole('link')).toHaveAttribute('href',/^https:/);
  }
  await page.getByLabel(/University or acronym/).fill('UQ');
  const submit = page.getByRole('button',{name:'Search faculty'});
  await submit.click();
  await expect(page.getByText(/PhD eligibility unconfirmed/).first()).toBeVisible();
  await page.getByLabel(/Only named PhD supervisors/).check();
  await submit.click();
  await expect(page.getByRole('region',{name:'Faculty directory'}).getByRole('status')).toContainText('No matches');
  if (!existsSync(indexFile)) {
    await expect(country.locator('option[value="BR"]')).toHaveCount(0);
    return;
  }
  await country.selectOption('BR');
  await page.getByLabel(/Name or field/).fill('psicologia');
  await page.getByRole('button',{name:'Search faculty'}).click();
  await expect(page.getByRole('region',{name:'Faculty directory'}).getByRole('article')).toHaveCount(10);
  await expect(page.getByText(/last listed 2024/).first()).toBeVisible();
});

test('US institution search distinguishes school records and scoped faculty',async ({page})=>{
  test.skip(process.env.FACULTY_INDEX_ENABLED==='false');
  await page.setViewportSize({width:375,height:845});
  await page.goto('/');
  await page.getByRole('button',{name:/Browse faculty directory/}).click();
  const dialog=page.getByRole('region',{name:'Faculty directory'});
  await dialog.getByRole('button',{name:'Browse US doctoral institutions'}).click();
  await expect(dialog.getByRole('status')).toContainText('891 matching institutions');
  const location=dialog.getByLabel(/Institution, city/);
  await location.fill('222178');
  await dialog.getByRole('button',{name:'Search institutions'}).click();
  await expect(dialog.getByText('No reviewed faculty profiles yet.')).toHaveCount(1);
  await expect(dialog.getByRole('button',{name:'View faculty'})).toHaveCount(0);
  await location.fill('126775');
  await dialog.getByRole('button',{name:'Search institutions'}).click();
  await expect(dialog.getByText('Colorado School of Mines')).toBeVisible();
  await dialog.getByRole('button',{name:'View faculty'}).click();
  await expect(dialog.getByRole('article')).toHaveCount(10);
  await expect(dialog.getByRole('article').first()).toContainText('Colorado School of Mines');
  expect(await dialog.evaluate(d=>d.scrollWidth-d.clientWidth)).toBe(0);
  await dialog.getByRole('button',{name:'Back to US institutions'}).click();
  await expect(location).toHaveValue('126775');
  await expect(dialog.getByRole('article')).toHaveCount(1);
  await dialog.getByRole('button',{name:'Clear filters'}).click();
  await expect(dialog.getByRole('article')).toHaveCount(10);
});

test('award evidence is separate from faculty roles in the US directory', async ({page})=>{
  test.skip(process.env.FACULTY_INDEX_ENABLED==='false');
  await page.goto('/');
  await page.getByRole('button',{name:/Browse faculty directory/}).click();
  const dialog=page.getByRole('region',{name:'Faculty directory'});
  await dialog.getByLabel(/University or acronym/).fill('Alabama Birmingham');
  const submit=dialog.getByRole('button',{name:'Search faculty'});
  await submit.click();
  await expect(dialog.getByRole('status')).toContainText('No matches');
  await dialog.getByLabel(/Include NSF CAREER/).check();
  await submit.click();
  await expect(dialog.getByRole('article').first()).toContainText('NSF CAREER investigator');
  await dialog.getByLabel(/Only named PhD supervisors/).check();
  await submit.click();
  await expect(dialog.getByRole('status')).toContainText('No matches');
});
