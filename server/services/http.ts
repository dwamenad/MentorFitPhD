import { lookup } from 'node:dns/promises';
import { request as httpRequest, type IncomingMessage } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { isIP } from 'node:net';

import { logEvent } from './logger.js';

type FetchWithPolicyOptions = {
  timeoutMs?: number;
  retries?: number;
  headers?: Record<string, string>;
};

const DEFAULT_TIMEOUT_MS = 5_000;
const DEFAULT_RETRIES = 2;
const USER_AGENT = 'MentorFit/1.0 (+http://localhost:3000)';
const MAX_REDIRECTS = 3;

function isPrivateOrReservedIp(address: string) {
  const normalized = address.toLowerCase().replace(/^\[|\]$/g, '');

  if (isIP(normalized) === 4) {
    const [first, second, third] = normalized.split('.').map(Number);
    return first === 0
      || first === 10
      || first === 127
      || (first === 100 && second >= 64 && second <= 127)
      || (first === 169 && second === 254)
      || (first === 172 && second >= 16 && second <= 31)
      || (first === 192 && (second === 168 || (second === 0 && [0, 2].includes(third)) || (second === 88 && third === 99)))
      || (first === 198 && second === 51 && third === 100)
      || (first === 203 && second === 0 && third === 113)
      || (first === 198 && (second === 18 || second === 19))
      || first >= 224;
  }

  if (isIP(normalized) === 6) {
    // Only globally routable unicast, excluding documentation and transition ranges.
    const canonical = new URL(`http://[${normalized}]/`).hostname.slice(1, -1);
    return !/^2[0-9a-f]{3}:|^3[0-9a-f]{3}:/.test(canonical)
      || /^2001:(?:[0-9a-f]{1,2}|1[0-9a-f]{2}|db8):|^2002:|^3fff:/.test(canonical);
  }

  return true;
}

export async function assertSafeExternalUrl(rawUrl: string) {
  return (await resolvePublicUrl(rawUrl)).url;
}

async function resolvePublicUrl(rawUrl: string) {
  const url = new URL(rawUrl);
  const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');

  if (url.username || url.password || !['http:', 'https:'].includes(url.protocol)) {
    throw new Error('Only public http or https URLs are allowed.');
  }

  if ((url.port && url.protocol === 'http:' && url.port !== '80') || (url.port && url.protocol === 'https:' && url.port !== '443')) {
    throw new Error('Only standard public web ports are allowed.');
  }

  if (hostname === 'localhost' || hostname.endsWith('.localhost') || hostname.endsWith('.local')) {
    throw new Error('Local network URLs are not allowed.');
  }

  const addresses = isIP(hostname)
    ? [{ address: hostname }]
    : await lookup(hostname, { all: true, verbatim: true });

  if (addresses.length === 0 || addresses.some(({ address }) => isPrivateOrReservedIp(address))) {
    throw new Error('Private, reserved, and link-local network addresses are not allowed.');
  }

  return { url, address: addresses[0].address };
}

async function fetchWithValidatedRedirects(rawUrl: string, init: RequestInit, signal: AbortSignal) {
  let currentUrl = rawUrl;

  for (let redirectCount = 0; redirectCount <= MAX_REDIRECTS; redirectCount += 1) {
    await assertSafeExternalUrl(currentUrl);
    const response = await fetch(currentUrl, {
      ...init,
      redirect: 'manual',
      signal,
    });

    if (response.status < 300 || response.status >= 400) {
      return response;
    }

    const location = response.headers.get('location');
    if (!location) {
      return response;
    }

    await response.body?.cancel();
    const next = new URL(location, currentUrl);
    if (next.origin !== new URL(currentUrl).origin) throw new Error('Unexpected API redirect.');
    currentUrl = next.href;
  }

  throw new Error(`Too many redirects while fetching ${new URL(rawUrl).hostname}.`);
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function shouldRetryStatus(status: number) {
  return status === 429 || status >= 500;
}

function computeRetryDelay(attempt: number, retryAfterHeader: string | null) {
  const retryAfterSeconds = Number(retryAfterHeader);
  if (Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0) {
    return Math.min(retryAfterSeconds * 1_000, 8_000);
  }

  const baseDelay = 350 * 2 ** attempt;
  const jitter = Math.floor(Math.random() * 250);
  return Math.min(baseDelay + jitter, 4_000);
}

function buildError(status: number) {
  return Object.assign(new Error(`Source responded with ${status}.`), { status });
}

function classifyError(error: unknown) {
  const status = typeof (error as { status?: unknown })?.status === 'number'
    ? (error as { status: number }).status
    : undefined;

  if (status === 429) {
    return 'rate_limited';
  }
  if (status && status >= 500) {
    return 'server_error';
  }
  if (status && status >= 400) {
    return 'client_error';
  }
  if (error instanceof Error && ['AbortError', 'TimeoutError'].includes(error.name)) {
    return 'timeout';
  }

  return 'network_error';
}

function sourceFromUrl(rawUrl: string) {
  try {
    const hostname = new URL(rawUrl).hostname;
    if (hostname.includes('openalex')) {
      return 'openalex';
    }
    if (hostname.includes('orcid')) {
      return 'orcid';
    }
    if (hostname.includes('semanticscholar')) {
      return 'semantic_scholar';
    }
    return 'faculty_page';
  } catch {
    return 'unknown';
  }
}

export async function fetchWithPolicy(rawUrl: string, init?: RequestInit, options?: FetchWithPolicyOptions) {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const retries = options?.retries ?? DEFAULT_RETRIES;

  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const timeout = AbortSignal.timeout(timeoutMs);
    const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout;

    try {
      const response = await fetchWithValidatedRedirects(rawUrl, {
        ...init,
        headers: {
          'user-agent': USER_AGENT,
          ...options?.headers,
          ...init?.headers,
        },
      }, signal);

      if (response.ok) {
        return response;
      }

      if (attempt >= retries || !shouldRetryStatus(response.status)) {
        await response.body?.cancel();
        throw buildError(response.status);
      }

      await response.body?.cancel();
      const retryDelay = computeRetryDelay(attempt, response.headers.get('retry-after'));
      await delay(retryDelay);
    } catch (error) {
      lastError = error;

      if (init?.signal?.aborted || attempt >= retries || classifyError(error) === 'client_error') {
        break;
      }

      await delay(computeRetryDelay(attempt, null));
    }
  }

  if (lastError instanceof Error) {
    await logEvent('external_source.failure', {
      source: sourceFromUrl(rawUrl),
      classification: classifyError(lastError),
      urlHost: (() => {
        try {
          return new URL(rawUrl).hostname;
        } catch {
          return 'unknown';
        }
      })(),
      reason: lastError.message,
    }, 'warn');
    throw lastError;
  }

  throw new Error('Source request failed.');
}

export async function fetchJsonWithPolicy<T>(rawUrl: string, init?: RequestInit, options?: FetchWithPolicyOptions) {
  const response = await fetchWithPolicy(rawUrl, init, {
    ...options,
    headers: {
      accept: 'application/json',
      ...options?.headers,
    },
  });

  if (!/^application\/(?:[\w.+-]+\+)?json(?:;|$)/i.test(response.headers.get('content-type') ?? '')) {
    await response.body?.cancel();
    throw new Error('Source returned an unexpected response format.');
  }
  return (await response.json()) as T;
}

// Pin the checked address for user-supplied pages. Keep the original hostname for TLS.
function requestPage(url: URL, address: string, signal: AbortSignal) {
  const request = url.protocol === 'https:' ? httpsRequest : httpRequest;
  return new Promise<IncomingMessage>((resolve, reject) => {
    request(url, {
      agent: false,
      signal,
      family: isIP(address),
      lookup: (_host, _options, done) => done(null, address, isIP(address)),
      headers: { accept: 'text/html,application/xhtml+xml', 'user-agent': USER_AGENT },
    }, resolve).on('error', reject).end();
  });
}

export async function readPageBody(response: AsyncIterable<Buffer>, contentType: string) {
  if (!/^(text\/html|application\/xhtml\+xml)(?:;|$)/i.test(contentType)) {
    throw new Error('Unsupported page format.');
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of response) {
    size += chunk.length;
    if (size > 1_048_576) throw new Error('Page exceeds the metadata preview limit.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

export async function fetchTextWithPolicy(rawUrl: string) {
  const signal = AbortSignal.timeout(10_000);
  let target = rawUrl;
  let retries = 0;
  for (let redirects = 0; redirects <= MAX_REDIRECTS;) {
    const { url, address } = await resolvePublicUrl(target);
    signal.throwIfAborted();
    const response = await requestPage(url, address, signal);
    const status = response.statusCode ?? 502;
    try {
      if (status >= 300 && status < 400 && response.headers.location) {
        target = new URL(response.headers.location, url).href;
        redirects++;
        continue;
      }
      if (status >= 500 && retries++ === 0) {
        response.destroy();
        await delay(computeRetryDelay(0, null));
        continue;
      }
      if (status !== 200) throw buildError(status);
      return await readPageBody(response, response.headers['content-type'] ?? '');
    } finally {
      response.destroy();
    }
  }
  throw new Error('Too many page redirects.');
}
