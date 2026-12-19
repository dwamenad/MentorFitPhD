import { findAwardRecords, validAwardTarget } from '../server/services/award-records.js';

export async function fetch(request: Request): Promise<Response> {
  const reply = (value: object, status = 200, headers: Record<string, string> = {}) =>
    Response.json(value, { status, headers: { 'cache-control': 'no-store', ...headers } });
  if (request.method !== 'POST') return reply({ error: 'Use POST to check awards.' }, 405, { Allow: 'POST' });
  const maxBytes = 2_048;
  if (Number(request.headers.get('content-length')) > maxBytes) return reply({ error: 'Request too large.' }, 413);
  const reader = request.body?.getReader();
  if (!reader) return reply({ error: 'A public advisor name and institution are required.' }, 400);
  let raw = '';
  let received = 0;
  const decoder = new TextDecoder();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > maxBytes) {
        void reader.cancel().catch(() => {});
        return reply({ error: 'Request too large.' }, 413);
      }
      raw += decoder.decode(value, { stream: true });
    }
    raw += decoder.decode();
    const advisor = validAwardTarget(JSON.parse(raw));
    if (advisor) return reply({ sources: await findAwardRecords(advisor) });
  } catch { /* Invalid or interrupted request. */ }
  return reply({ error: 'A public advisor name and institution are required.' }, 400);
}

export default { fetch };
