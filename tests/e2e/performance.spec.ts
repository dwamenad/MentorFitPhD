import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

test('guest performance sample', async ({ browser, baseURL }, info) => {
  test.skip(!process.env.MEASURE || info.project.name !== 'light', 'Run with npm run measure');
  test.setTimeout(120000);
  const scripts = [...readFileSync('dist/index.html', 'utf8').matchAll(/(?:href|src)="(\/assets\/[^"]+\.js)"/g)].map(m => m[1]);
  const bytes = scripts.reduce((sum, url) => sum + gzipSync(readFileSync('dist' + url)).length, 0);
  const samples: Record<string,number[]> = { fcp: [], api: [], discovery: [] };
  for (let i = 0; i < 15; i++) {
    const page = await browser.newPage({ baseURL });
    await page.goto('/');
    const button = page.getByRole('button', { name: /try an example/i });
    await button.waitFor();
    const response = page.waitForResponse(r => r.url().endsWith('/api/discover-researchers'));
    const start = performance.now();
    await button.click();
    const res = await response;
    await res.finished();
    expect(res.ok()).toBeTruthy();
    await page.getByRole('button', { name: 'View evidence' }).first().waitFor();
    samples.discovery.push(performance.now() - start);
    const timing = res.request().timing();
    samples.api.push(timing.responseEnd - timing.requestStart);
    samples.fcp.push(await page.evaluate(() => performance.getEntriesByName('first-contentful-paint')[0].startTime));
    await page.close();
  }
  expect(bytes).toBeGreaterThan(0);
  expect(bytes).toBeLessThanOrEqual(318389);
  console.log('Initial JS gzip bytes', bytes);
  for (const [name, values] of Object.entries(samples)) {
    values.sort((a,b) => a-b);
    console.log(name, 'ms p50/p95', values[7].toFixed(1), values[14].toFixed(1));
  }
});
