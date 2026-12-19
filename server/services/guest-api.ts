import { randomUUID } from 'node:crypto';

export const errorCodes: Record<number, string> = {
  400: 'INVALID_INPUT', 401: 'AUTH_REQUIRED', 403: 'FORBIDDEN', 404: 'NOT_FOUND',
  405: 'METHOD_NOT_ALLOWED', 413: 'PAYLOAD_TOO_LARGE', 429: 'RATE_LIMITED', 504: 'TIMEOUT',
};

export function guestReply() {
  const requestId = randomUUID();
  return (body: object, status = 200, headers: Record<string, string> = {}) => {
    const ok = status < 400;
    const code = ok ? {} : { code: errorCodes[status] ?? 'SERVICE_UNAVAILABLE' };
    return Response.json({ ...code, ...body, ok, requestId }, {
      status, headers: { 'cache-control': 'no-store', 'x-request-id': requestId, ...headers },
    });
  };
}

export async function readGuestBody(request: Request, maxBytes: number) {
  if (Number(request.headers.get('content-length')) > maxBytes) throw new RangeError();
  const reader = request.body?.getReader();
  if (!reader) throw new SyntaxError();
  const decoder = new TextDecoder();
  let raw = '';
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    received += value.byteLength;
    if (received > maxBytes) {
      void reader.cancel().catch(() => {});
      throw new RangeError();
    }
    raw += decoder.decode(value, { stream: true });
  }
  return JSON.parse(raw + decoder.decode());
}
