import { guestGuard, guestReply, readGuestBody } from '../server/services/guest-api.js';
import { queryFaculty } from '../server/faculty/query.js';

const guard = guestGuard(120);
export async function fetch(request: Request) {
  const reply = guestReply();
  if (request.method !== 'POST') return reply({error:'Use POST.'},405,{Allow:'POST'});
  const blocked = guard(request,reply);
  if (blocked) return blocked;
  let input;
  try { input = await readGuestBody(request,2048); }
  catch (e) { return reply({error:'Invalid directory request.'},e instanceof RangeError ? 413 : 400); }
  const result = await queryFaculty(input);
  return reply(result.body,result.status);
}
export default { fetch };
