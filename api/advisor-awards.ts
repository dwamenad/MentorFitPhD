import { guestGuard, guestReply, readGuestBody } from '../server/services/guest-api.js';
import { findAwardRecords, validAwardTarget } from '../server/services/award-records.js';

const guard = guestGuard(120);

export async function fetch(request: Request): Promise<Response> {
  const reply = guestReply();
  if (request.method !== 'POST') return reply({ error: 'Use POST to check awards.' }, 405, { Allow: 'POST' });
  const blocked = guard(request, reply);
  if (blocked) return blocked;
  let advisor;
  let refresh = false;
  try {
    const body = await readGuestBody(request, 2048);
    advisor = validAwardTarget(body);
    refresh = body?.refresh === true;
  } catch (error) {
    if (error instanceof RangeError) return reply({ error: 'Request too large.' }, 413);
  }
  if (!advisor) return reply({ error: 'A public advisor name and institution are required.' }, 400);
  try {
    return reply({ sources: await findAwardRecords(advisor, refresh) });
  } catch {
    return reply({ error: 'Award sources unavailable. Try again later.' }, 503);
  }
}

export default { fetch };
