import test from 'node:test';
import assert from 'node:assert/strict';
import { fetch as status } from '../api/guest-status.js';

test('guest deployment identifies local storage and unavailable services', async () => {
  for (const [path, expected] of [['health', 200], ['readiness', 200], ['auth/me', 200], ['workspace', 503], ['billing/checkout-status', 503], ['unknown', 404]] as const) {
    const response = await status(new Request('https://example.test/api/' + path));
    const body = await response.json();
    assert.equal(response.status, expected);
    assert.equal(body.requestId, response.headers.get('x-request-id'));
    assert.equal(body.ok, expected === 200);
    if (path === 'auth/me') {
      assert.equal(body.user, null);
      assert.equal(body.authConfig.accountsEnabled, false);
    }
    if (path === 'readiness') assert.equal(body.environment.dataStore, 'This browser only');
  }
});
