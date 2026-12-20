import { hasBrazilIndex, hasFacultyIndex } from '../server/faculty/location.js';
import { guestReply } from '../server/services/guest-api.js';
import type { ReadinessReport } from '../src/types.js';

export async function fetch(request: Request) {
  const reply = guestReply();
  const url = new URL(request.url);
  const path = url.pathname === '/api/guest-status' ? url.searchParams.get('route') : url.pathname.slice(5);
  if (path === 'readiness' || path === 'health' || path === 'auth/me') {
    if (request.method !== 'GET') return reply({ error: 'Use GET.' }, 405, { Allow: 'GET' });
    if (path === 'health') return reply({ status: 'ok', mode: 'guest' });
    if (path === 'auth/me') return reply({
      user: null, workspace: null,
      authConfig: { facultyIndex: hasFacultyIndex(), brazilIndex: hasBrazilIndex(), accountsEnabled: false, googleOAuthEnabled: false, stripeBillingEnabled: false, proPriceLabel: '' },
    });
    const report: ReadinessReport = {
      generatedAt: new Date().toISOString(),
      environment: { appEnv: process.env.VERCEL_ENV, nodeEnv: process.env.NODE_ENV ?? 'development',
        appUrl: url.origin, port: url.port || '443', dataStore: 'This browser only' },
      summary: { ready: 1, attention: 1, todo: 0 },
      categories: [{ id: 'guest', label: 'Guest access', items: [
        { id: 'research', label: 'Research tools', status: 'ready', detail: 'OpenAlex discovery, profile previews and public awards are enabled. Source availability varies.' },
        { id: 'sync', label: 'Local storage', status: 'attention', detail: 'Account sync, Google sign-in and billing are unavailable on this host.' },
      ] }],
    };
    return reply({ ...report, mode: 'guest' });
  }
  if (/^(auth\/|billing\/|workspace$)/.test(path ?? '')) {
    return reply({ code: 'GUEST_ONLY', error: 'This deployment supports local guest workspaces only.' }, 503);
  }
  return reply({ error: 'API route not found.' }, 404);
}

export default { fetch };
