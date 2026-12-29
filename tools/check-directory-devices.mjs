// Run with node tools/check-directory-devices.mjs <app URL> after installing Playwright browsers.
import {chromium, webkit, devices, expect} from '@playwright/test';

const root=process.argv[2] || 'http://127.0.0.1:4175';
for (const [engine,device] of [[webkit,'iPhone 13'],[chromium,'Pixel 5'],[webkit,'Desktop Safari'],[chromium,'Desktop Chrome']]) {
  const browser=await engine.launch();
  try {
    const page=await browser.newPage(devices[device]);
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    const noOverflow=async()=>expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    const button=(scope,name)=>scope.getByRole('button',{name,exact:true});
    await page.goto(root);
    await page.locator('#quick-search-country').selectOption('FR');
    await button(page,'Browse faculty directory').click();
    const directory=page.getByRole('region',{name:'Faculty directory'});
    const records=directory.getByRole('article');
    await expect(records.first()).toContainText('Université Paris Cité');
    await button(directory,'Next').click();
    await expect(button(directory,'Previous')).toBeEnabled();
    for(const row of [records.nth(2),records.nth(4)]) {
      const save=button(row,'Save');
      await save.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
      const top=await row.evaluate(el=>el.getBoundingClientRect().top);
      if(devices[device].hasTouch) await save.tap();
      else await save.click();
      await expect(button(row,'Saved')).toBeVisible({timeout:45000});
      await expect(button(directory,'Previous')).toBeEnabled();
      expect(Math.abs(await row.evaluate(el=>el.getBoundingClientRect().top)-top)).toBeLessThan(2);
      await noOverflow();
    }
    await button(records.nth(4),'Compare').click();
    await expect(button(records.nth(4),'Comparing')).toBeVisible({timeout:45000});
    await expect(directory.getByLabel('Country')).toHaveValue('FR');
    await expect(button(directory,'Saved')).toHaveCount(2);
    await page.goto(root);
    await button(page,'Return to workspace').or(page.getByLabel('Search researchers')).first().waitFor();
    await noOverflow();
    const fresh=await browser.newPage(devices[device]);
    fresh.on("pageerror",error=>errors.push(error.message));
    await fresh.goto(root);
    await fresh.locator('#quick-search-country').selectOption('FR');
    const search=fresh.getByLabel('Topic, professor, university or department');
    await search.fill('autobiographical memory');
    await search.press('Enter');
    await fresh.getByRole('button',{name:/Search directory topics for/}).click();
    await fresh.getByText(/Doctoral supervisors ·/).click();
    await expect(fresh.getByText('Pascale Piolino',{exact:true}).first()).toBeVisible();
    expect(await fresh.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    expect(errors).toEqual([]);
    console.log(device,engine.name(),browser.version(),'passed');
  } finally {await browser.close()}
}
