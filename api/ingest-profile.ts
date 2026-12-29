import { guestGuard, guestReply, readGuestBody } from '../server/services/guest-api.js';
import { manualPreview, validProfile } from '../server/services/manual-preview.js';

const guard = guestGuard(30);

export async function fetch(request: Request): Promise<Response> {
  const reply = guestReply();
  if (request.method !== 'POST') return reply({ error: 'Use POST to preview a profile.' }, 405, { Allow: 'POST' });
  const blocked = guard(request, reply);
  if (blocked) return blocked;
  let body;
  try {
    body = await readGuestBody(request, 16_384);
  } catch (error) {
    return reply({ error: 'Invalid preview request.' }, error instanceof RangeError ? 413 : 400);
  }
  if (typeof body?.url !== 'string' || !validProfile(body.studentProfile)) {
    return reply({ error: 'Provide a public URL and a valid student profile.' }, 400);
  }
  try {
    const result = await manualPreview(body.url, body.studentProfile, undefined, body.selection, body.enrich===true);
    return reply(result.body, result.status);
  } catch {
    return reply({ error: 'Preview unavailable. Try again later.' }, 503);
  }
}

export default { fetch };
