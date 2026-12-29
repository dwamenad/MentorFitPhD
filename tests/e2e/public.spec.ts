import { expect, test } from '@playwright/test';

test.use({ javaScriptEnabled: false });
test('public information and link previews work without client scripts', async ({ page, request }) => {
  const origin = 'https://mentorfit-phd.vercel.app';
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Find your PhD advisor');
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', origin+'/mentorfit-social.png');
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image');
  const image = await request.get('/mentorfit-social.png');
  expect(image.headers()['content-type']).toContain('image/png');
  const bytes = await image.body();
  expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([1200,630]);
  const robots = await request.get('/robots.txt');
  expect(robots.headers()['content-type']).toContain('text/plain');
  expect(await robots.text()).toContain('Sitemap: '+origin+'/sitemap.xml');
  const sitemap = await request.get('/sitemap.xml');
  expect(sitemap.headers()['content-type']).toContain('xml');
  const xml = await sitemap.text();
  for (const path of ['/', '/privacy/', '/terms/', '/methodology/']) {
    expect(xml).toContain('<loc>'+origin+path+'</loc>');
    if (path !== '/') {
      await page.goto('/');
      await page.locator('footer a[href="'+path+'"]').click();
    }
    await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href',origin+path);
    await expect(page.locator('meta[name=description]')).toHaveAttribute('content', /.+/);
    await expect(page.getByRole('heading', {level:1})).toBeVisible();
  }
  expect((await page.goto('/unknown-public-path'))?.status()).toBe(404);
  await expect(page.getByRole('heading',{level:1})).toHaveText('Page not found');
});
