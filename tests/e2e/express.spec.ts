import { expect, test } from '@playwright/test';

test('built SPA and Express share an origin without browser route mocks', async ({ page, request }) => {
  const health = await request.get('/api/health');
  expect(await health.json()).toMatchObject({ ok: true, status: 'ok', requestId: health.headers()['x-request-id'] });
  const missing = await request.get('/api/unknown');
  expect(missing.status()).toBe(404);
  expect(await missing.json()).toMatchObject({ ok: false, code: 'NOT_FOUND' });
  expect((await request.get('/workspace')).headers()['content-type']).toContain('text/html');
  await page.goto('/');
  await page.getByRole('button', { name: /try an example/i }).click();
  const cards = page.getByRole('article').filter({ hasText: 'API Fixture' });
  await expect(cards).toHaveCount(12);
  await cards.first().getByRole('button', { name: 'View profile' }).click();
  await expect(page.getByRole('complementary',{name:/researcher profile/})).toBeVisible();
  await page.keyboard.press('Escape');
  await cards.first().getByRole('button', { name: 'Save', exact: true }).click();
  for (let i = 0; i < 4; i++) await cards.nth(i).getByRole('button', { name: 'Compare', exact: true }).click();
  await page.reload();
  await page.getByRole('button', {name:'Return to workspace', exact:true}).click();
  await expect(page.getByText('4/4 selected')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeVisible();
  await page.getByRole('button', { name: /compare 4 researchers/i }).click();
  await expect(page.getByRole('table').getByRole('link',{name:'View profile'})).toHaveCount(4);
});

test('real sessions keep guest, A and B separate on a shared browser', async ({page})=>{
  const id = crypto.randomUUID();
  const credentials = (user:string) => ({name:'Test '+user,email:user+id+'@example.test',password:'Test-'+id});
  const signup = async (user:string) => {
    const response = await page.request.post('/api/auth/signup',{data:credentials(user)});
    expect(response.status()).toBe(201);
    return (await response.json()).user.id;
  };
  const workspace = async () => (await (await page.request.get('/api/workspace')).json()).workspace;
  const button = (name:string) => page.getByRole('button',{name,exact:true});
  await page.goto('/');
  await button('Try an example').click();
  await button('View profile').first().waitFor();
  await button('Workspace menu').click();
  await button('Create account').click();
  const form = page.getByRole('dialog');
  const a = credentials('a');
  await form.getByLabel('Name',{exact:true}).fill(a.name);
  await form.getByLabel('Email',{exact:true}).fill(a.email);
  await form.getByLabel('Password',{exact:true}).fill(a.password);
  const confirm = page.waitForEvent('dialog').then(async d=>{
    expect(d.message()).toContain('Copy this guest workspace');
    await d.accept();
  });
  await form.getByRole('button',{name:'Create Account',exact:true}).last().click();
  await confirm;
  await expect.poll(async ()=>(await workspace()).studentProfile?.name).toBe('Example search');
  await button('Save').first().click();
  await button('Workspace menu').click();
  await button('Sign out').click();
  await expect.poll(async ()=>(await page.request.get('/api/workspace')).status()).toBe(401);
  await expect(button('Saved')).toHaveCount(0);
  await signup('b');
  await page.reload();
  await expect(button('Try an example')).toBeVisible();
  await page.waitForTimeout(1000);
  expect((await workspace()).studentProfile).toBeNull();
  await button('Sign out').click();
  await expect(button('View profile').first()).toBeVisible();
  expect((await page.request.post('/api/auth/login',{data:a})).ok()).toBe(true);
  await page.reload();
  await page.getByRole('button', {name:'Return to workspace', exact:true}).click();
  await expect(button('Saved')).toHaveCount(1);
  expect((await workspace()).shortlistIds).toHaveLength(1);
});

test('directory selection saves the indexed identity without inventing publications', async ({page})=>{
  await page.goto('/');
  await page.locator('#quick-search-topic').fill('Colorado School of Mines');
  await page.locator('#quick-search-topic').press('Enter');
  const first=page.getByRole('article').first();
  const name=await first.getByRole('heading').innerText();
  await first.getByRole('button',{name:'Save',exact:true}).click();
  await expect(first.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
  const second=page.getByRole('article').nth(1);
  await second.getByRole('button',{name:'Save',exact:true}).click();
  await expect(second.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
  await expect(first.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
  await first.getByRole('button',{name:'View profile'}).click();
  await expect(page.getByRole('complementary')).toHaveAccessibleName(name+' researcher profile');
  await expect(page.getByRole('button',{name:'Remove from shortlist'})).toBeVisible();
  await expect(page.getByText(/No publications verified/)).toBeVisible();
});

test('Discover accepts a university, department and immediate name submission without inferring interests',async({page})=>{
  await page.goto('/');
  const search=page.getByRole('textbox').first();
  for (const query of ['University of Southern California','Department of Psychology']) {
    await search.fill(query);
    await search.press('Enter');
    await expect(page.getByRole('article').first()).toBeVisible();
    await expect(page.getByLabel('Search researchers')).toHaveValue(query);
  }
  await search.fill('Payam Piray');
  await search.press('Enter');
  await expect(page.getByRole('main',{name:/researcher profile/})).toBeVisible();
  await expect(page.getByText(/Add your own research interests/).first()).toBeVisible();
  await page.reload();
  await page.getByRole('button', {name:'Return to workspace', exact:true}).click();
  await page.getByRole('button',{name:/Back to results/}).click();
  await expect(page.getByText('Strong match')).toHaveCount(0);
  await page.getByRole('button',{name:'Research brief',exact:true}).click();
  await expect(page.getByLabel('Research interests')).toHaveValue('');
  await page.getByLabel('Research interests').fill('Gambling and decision neuroscience');
  await page.getByRole('button',{name:'Save and search'}).click();
  await expect(page.getByRole('article').filter({hasText:'API Fixture'}).first()).toBeVisible();
});

test('narrow quick search keeps country reachable before submit and explains invalid input', async ({page}) => {
  await page.setViewportSize({width: 320, height: 800});
  await page.goto('/');
  const form = page.getByRole('form', {name: 'Quick advisor search'});
  const query = form.getByRole('textbox');
  await query.press('Enter');
  await expect(query).toBeFocused();
  await expect(query).toHaveAttribute('aria-invalid', 'true');
  await expect(query).toHaveAccessibleDescription(/at least two characters/);
  await query.fill('social cognition');
  await expect(form.getByRole('alert')).toHaveCount(0);
  await page.keyboard.press('Tab');
  await expect(form.getByLabel('Country')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(form.getByLabel('Method')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(form.getByRole('button', {name: 'Find advisors'})).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('sign in opens the login form and keyboard users can switch modes', async ({page}) => {
  await page.goto('/');
  await page.getByRole('button', {name: 'Sign in', exact: true}).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', {name: 'Sign in to MentorFit'})).toBeVisible();
  await dialog.getByLabel('Password').press('Enter');
  await expect(dialog.getByLabel('Email')).toBeFocused();
  await dialog.getByRole('button', {name: 'Create Account', pressed: false}).press('Enter');
  await expect(dialog.getByLabel('Name', {exact: true})).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('narrow setup focuses each step and reviews optional preferences before searching', async ({page}) => {
  await page.setViewportSize({width: 320, height: 640});
  await page.goto('/');
  await page.getByRole('button', {name: 'Add research preferences'}).click();
  const heading = page.getByRole('heading', {level: 1});
  await expect(heading).toBeFocused();
  await page.getByLabel('Entry year').fill('2029');
  await page.getByRole('button', {name: 'Continue'}).click();
  await expect(page.getByRole('heading', {name: /Describe what/})).toBeFocused();
  await page.getByPlaceholder(/I am interested/i).fill('memory consolidation');
  await page.getByRole('button', {name: 'Continue'}).click();
  await expect(page.getByRole('heading', {name: 'Review your search'})).toBeFocused();
  await expect(page.locator('dl')).toContainText('2029');
  await expect(page.locator('dl')).toContainText('All available countries');
  await page.getByRole('button', {name: 'Back'}).click();
  await expect(page.getByPlaceholder(/I am interested/i)).toHaveValue('memory consolidation');
});

test('canceling reset in a short landscape viewport keeps the workspace', async ({page}) => {
  await page.setViewportSize({width: 640, height: 320});
  await page.goto('/');
  await page.getByRole('button', {name: 'Try an example'}).click();
  const cards = page.getByRole('article');
  await expect(cards.first()).toBeVisible();
  await page.getByRole('button', {name: 'Workspace menu'}).click();
  await page.getByRole('button', {name: 'Reset workspace'}).click();
  await page.getByRole('button', {name: 'Cancel', exact: true}).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(cards.first()).toBeVisible();
});

test('unified filters and comparison headers stay aligned on a phone', async ({page}) => {
  await page.setViewportSize({width: 320, height: 540});
  await page.goto('/');
  await page.getByRole('button', {name: 'Try an example'}).click();
  const cards = page.getByRole('article');
  await expect(cards.first()).toBeVisible();
  await expect(page.getByRole('button', {name: 'More filters'})).toBeVisible();
  await expect(page.getByRole('button',{name:'Browse faculty directory'})).toHaveCount(0);
  for (let i = 0; i < 4; i++) {
    await cards.nth(i).getByRole('button', {name: 'Compare', exact: true}).click();
  }
  await page.getByRole('button', {name: 'Compare 4 researchers'}).click();
  const table = page.getByRole('region', {name: 'Application comparison'});
  await table.scrollIntoViewIfNeeded();
  await table.evaluate(node => {
    node.scrollTop = node.scrollHeight;
    node.scrollLeft = node.scrollWidth;
  });
  await expect.poll(() => table.evaluate(node => {
    const bounds = node.getBoundingClientRect();
    const name = node.querySelector('thead th:last-child')!.getBoundingClientRect();
    const row = node.querySelector('tbody tr:last-child th')!.getBoundingClientRect();
    return node.scrollLeft > 0 && node.scrollHeight === node.clientHeight &&
      Math.abs(name.top - bounds.top) < 3 && Math.abs(row.left - bounds.left) < 3 &&
      name.right <= bounds.right && name.right > bounds.left + row.width;
  })).toBe(true);
});

test('shortlist filters stay local and unsaved profile changes survive tab switches',async ({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('/');
  const button = (name:string)=>page.getByRole('button',{name,exact:true}).first();
  const tab = (name:string)=>page.getByRole('navigation',{name:'Workspace'}).getByRole('button',{name:new RegExp('^'+name)}).click();
  await button('Try an example').click();
  await button('Save').click();
  await tab('Shortlist');
  await page.getByLabel('Search researchers').fill('local-only-annotation');
  await expect(page.getByText('No saved advisors match these filters')).toBeVisible();
  await tab('Discover');
  await expect(page.getByLabel('Search researchers')).toHaveValue('working memory and selective attention');
  await expect(button('Saved')).toBeVisible();
  await button('Research brief').click();
  await page.getByLabel('Research interests').fill('sleep and memory');
  await tab('Compare');
  await button('Research brief').click();
  await expect(page.getByLabel('Research interests')).toHaveValue('sleep and memory');
  await button('Cancel editing').click();
  await button('Research brief').click();
  await expect(page.getByLabel('Research interests')).not.toHaveValue('sleep and memory');
});

test('country follows the search and changing it replaces the results',async ({page})=>{
  await page.goto('/');
  await page.locator('#quick-search-country').selectOption('CA');
  const search=page.locator('#quick-search-topic');
  await search.fill('University of British Columbia');
  await search.press('Enter');
  const country=page.getByLabel('Country',{exact:true});
  await expect(country).toHaveValue('CA');
  await expect(page.getByRole('article').first()).toContainText('Canada');
  await country.selectOption('FR');
  await expect(page.getByRole('article')).toHaveCount(0);
  await expect(country).toHaveValue('FR');
  await page.getByLabel('Search researchers').fill('Université Paris Cité');
  await page.getByLabel('Search researchers').press('Enter');
  await expect(page.getByRole('article').first()).toContainText('Université Paris Cité');
});

test('French topic listings show university evidence without claiming publication fit',async({page})=>{
  const result=await page.request.post('/api/faculty-index',{data:{mode:'topic',query:'autobiographical memory',discipline:'Any discipline',selected:['FR']}});
  const row=(await result.json()).records.find((r:{name:string})=>r.name==='Pascale Piolino');
  expect(row.source).toMatch(/^https:\/\/ed261\.u-paris\.fr/);
  await page.route('**/api/discover-researchers',r=>r.fulfill({json:{professors:[],leads:[{
    directory:row,id:'roster-piolino',fullName:row.name,institution:row.institution,department:row.field,
    countryCode:'FR',profileOrigin:'discovery',urls:{},publications:[]
  }]}}));
  await page.goto('/');
  await page.locator('#quick-search-country').selectOption('FR');
  const search=page.locator('#quick-search-topic');
  await search.fill('autobiographical memory');
  await search.press('Enter');
  await expect(page.getByRole('article')).toHaveCount(1);
  const lead=page.getByRole('article').filter({hasText:row.name});
  await expect(lead).toContainText('Publication fit unknown');
  await lead.getByRole('button',{name:'Compare'}).click();
  await expect(lead.getByRole('button',{name:'Compare'})).toHaveAttribute('aria-pressed','true');
  await lead.getByRole('button',{name:'View profile'}).click();
  await expect(page.locator('main a').filter({hasText:/checked/}).first()).toHaveAttribute('href',row.source);
});

test('department search reaches beyond the displayed directory page and resets pagination',async({page})=>{
  await page.goto('/');
  await page.locator('#quick-search-country').selectOption('US');
  const input=page.locator('#quick-search-topic');
  await input.fill('Colorado School of Mines');
  await input.press('Enter');
  const names=page.locator('article h2');
  await expect(names.first()).toBeVisible();
  const first=await names.allTextContents();
  await page.getByRole('button',{name:'More matches',exact:true}).click();
  await expect(page.getByRole('button',{name:'Previous matches'})).toBeVisible();
  await page.getByRole('button',{name:'More filters'}).click();
  await page.getByLabel('Department or field').fill('Physics');
  const pending=page.waitForResponse(r=>r.url().endsWith('/api/faculty-index') &&
    r.request().postDataJSON()?.indexFilters?.department==='Physics');
  await page.getByRole('button',{name:'Show results'}).click();
  const response=await pending;
  expect(response.request().postDataJSON().offset).toBe(0);
  const {records}=await response.json();
  expect(records.every((r:{field:string})=>/physics/i.test(r.field))).toBe(true);
  await expect(page.getByRole('button',{name:'Previous matches'})).toHaveCount(0);
  await expect(names.first()).toHaveText(records[0].name);
  expect((await names.allTextContents()).some(name=>!first.includes(name))).toBe(true);
  await page.getByRole('button',{name:'Clear filters'}).click();
  await expect(names.first()).toHaveText(first[0]);
});

test('a campus and subject together route to the matching directory',async({page})=>{
  await page.goto('/');
  await page.locator('#quick-search-country').selectOption('US');
  const input=page.locator('#quick-search-topic');
  await input.fill('Temple Psychology');
  await input.press('Enter');
  const cards=page.getByRole('article');
  await expect(cards.first()).toContainText('Temple University');
  await expect(cards.first()).toContainText('Psychology and Neuroscience');
  await expect(page.getByRole('button',{name:'More matches',exact:true})).toBeVisible();
});

test('academic disciplines open topic results instead of a researcher',async({page})=>{
  await page.goto('/');
  for(const term of ['Computer Science','Data Science','Psychology','Machine Learning']){
    const input=page.locator('#quick-search-topic, #discover-query').first();
    await input.fill(term);
    const request=page.waitForRequest('**/api/discover-researchers');
    await input.press('Enter');
    expect((await request).postDataJSON().studentProfile.researchInterests).toBe(term);
    await expect(page.getByRole('article').first()).toBeVisible();
    await expect(page).not.toHaveURL(/#researcher/);
    await expect(page.getByRole('heading',{name:term,exact:true})).toHaveCount(0);
  }
});
