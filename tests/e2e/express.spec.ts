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
  await expect(cards).toHaveCount(10);
  await cards.first().getByRole('button', { name: 'View profile' }).click();
  await expect(page.getByRole('main',{name:/researcher profile/})).toBeVisible();
  await page.keyboard.press('Escape');
  await cards.first().getByRole('button', { name: 'Save', exact: true }).click();
  for (let i = 0; i < 4; i++) await cards.nth(i).getByRole('button', { name: 'Compare', exact: true }).click();
  await page.reload();
  await expect(page.getByText('4/4 selected')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeVisible();
  await page.getByRole('button', { name: /compare 4 researchers/i }).click();
  await expect(page.getByText('Paper to read', { exact: true })).toHaveCount(4);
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
  await expect(button('Saved')).toHaveCount(1);
  expect((await workspace()).shortlistIds).toHaveLength(1);
});

test('directory selection saves the indexed identity without inventing publications', async ({page})=>{
  await page.goto('/');
  await page.getByRole('button',{name:/advanced filters/i}).click();
  const first=page.getByRole('region',{name:'Advanced filters'}).getByRole('article').first();
  const name=await first.getByRole('heading').innerText();
  await first.getByRole('button',{name:'Save',exact:true}).click();
  await expect(page.getByRole('main')).toHaveAccessibleName(name+' researcher profile');
  await expect(page.getByRole('button',{name:'Remove from shortlist'})).toBeVisible();
  await expect(page.getByText(/No publications verified/)).toBeVisible();
});

test('Discover accepts a university, department and immediate name submission without inferring interests',async({page})=>{
  await page.goto('/');
  const search=page.getByLabel('Topic, professor, university or department');
  for (const query of ['University of Southern California','Department of Psychology']) {
    await search.fill(query);
    await search.press('Enter');
    await expect(page.getByRole('region',{name:'Matching faculty'})).toBeVisible();
  }
  await search.fill('Payam Piray');
  await search.press('Enter');
  await expect(page.getByRole('main',{name:/researcher profile/})).toBeVisible();
  await expect(page.getByText(/Add your own research interests/).first()).toBeVisible();
  await page.reload();
  await page.getByRole('button',{name:/Back to results/}).click();
  await expect(page.getByText('Strong match')).toHaveCount(0);
  await page.getByRole('button',{name:'My Profile'}).click();
  await expect(page.getByLabel('Research interests')).toHaveValue('');
  await page.getByLabel('Research interests').fill('Gambling and decision neuroscience');
  await page.getByRole('button',{name:'Save and search'}).click();
  await expect(page.getByRole('article').filter({hasText:'API Fixture'}).first()).toBeVisible();
});
