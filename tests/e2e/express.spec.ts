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
  await cards.first().getByRole('button', { name: 'View evidence' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await cards.first().getByRole('button', { name: 'Save', exact: true }).click();
  for (let i = 0; i < 4; i++) await cards.nth(i).getByRole('button', { name: 'Compare', exact: true }).click();
  await page.reload();
  await expect(page.getByText('4/4 selected')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeVisible();
  await page.getByRole('button', { name: /compare 4 researchers/i }).click();
  await expect(page.getByText('Paper to read', { exact: true })).toHaveCount(4);
});
