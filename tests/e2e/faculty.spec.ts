import { test, expect } from '@playwright/test';
import { existsSync } from 'node:fs';
import { indexFile } from '../../server/faculty/location';

test('faculty directory is optional, paged and independent from ranked discovery',async ({page})=>{
  await page.setViewportSize({width:375,height:845});
  const button = page.getByRole('button',{name:/Browse graduate faculty/});
  await page.route('**/api/auth/me',r=>r.fulfill({json:{user:null,workspace:null,authConfig:{accountsEnabled:false,facultyIndex:true}}}));
  const offsets:number[]=[];
  await page.route('**/api/faculty-index',r=>{
    const body=r.request().postDataJSON();
    offsets.push(body.offset);
    expect(body).toMatchObject({query:'psicologia',institution:'USP',doctoral:true,historical:false});
    return r.fulfill({json:{profiles:110000,latest:85000,more:body.offset===0,records:Array.from({length:10},(_,i)=>({
      name:'Fixture '+(i+body.offset),year:2024,appointments:[{institution:'Fixture University',acronym:'USP',program:'Psicologia',field:'Education',role:'Permanent',doctoral:true}],
    }))}});
  });
  await page.goto('/');
  await button.click();
  const dialog=page.getByRole('dialog');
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

test('built directory availability follows the server artifact', async ({page})=>{
  await page.goto('/');
  await page.getByRole('button',{name:'Try an example'}).waitFor();
  const button=page.getByRole('button',{name:/Browse graduate faculty/});
  if (!existsSync(indexFile) || process.env.FACULTY_INDEX_ENABLED==='false') {
    await expect(button).toHaveCount(0);
    return;
  }
  await button.click();
  await page.getByLabel(/Name or field/).fill('psicologia');
  await page.getByRole('button',{name:'Search faculty'}).click();
  await expect(page.getByRole('dialog').getByRole('article')).toHaveCount(10);
  await expect(page.getByText(/last listed 2024/).first()).toBeVisible();
});
