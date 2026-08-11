import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

import { logEvent } from './logger';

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
    const [first, second] = normalized.split('.').map(Number);
    return first === 0
      || first === 10
      || first === 127
      || (first === 100 && second >= 64 && second <= 127)
      || (first === 169 && second === 254)
      || (first === 172 && second >= 16 && second <= 31)
      || (first === 192 && second === 168)
      || (first === 198 && (second === 18 || second === 19))
      || first >= 224;
  }

  if (isIP(normalized) === 6) {
    if (normalized.startsWith('::ffff:')) {
      return isPrivateOrReservedIp(normalized.slice('::ffff:'.length));
    }

    return normalized === '::'
      || normalized === '::1'
      || normalized.startsWith('fc')
      || normalized.startsWith('fd')
      || normalized.startsWith('fe8')
      || normalized.startsWith('fe9')
      || normalized.startsWith('fea')
      || normalized.startsWith('feb');
  }

  return true;
}

export async function assertSafeExternalUrl(rawUrl: string) {
  const url = new URL(rawUrl);
  const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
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

  return url;
}

async function fetchWithValidatedRedirects(rawUrl: string, init: RequestInit, controller: AbortController) {
  let currentUrl = rawUrl;

  for (let redirectCount = 0; redirectCount <= MAX_REDIRECTS; redirectCount += 1) {
    await assertSafeExternalUrl(currentUrl);
    const response = await fetch(currentUrl, {
      ...init,
      redirect: 'manual',
      signal: controller.signal,
    });

    if (response.status < 300 || response.status >= 400) {
      return response;
    }

    const location = response.headers.get('location');
    if (!location) {
      return response;
    }

    currentUrl = new URL(location, currentUrl).toString();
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

function buildError(status: number, url: string, body: string) {
  const message = body.trim().slice(0, 180);
  const error = new Error(`${url} responded with ${status}${message ? `: ${message}` : ''}`);
  (error as Error & { status?: number }).status = status;
  return error;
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
  if (error instanceof Error && error.name === 'AbortError') {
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
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetchWithValidatedRedirects(rawUrl, {
        ...init,
        headers: {
          'user-agent': USER_AGENT,
          ...options?.headers,
          ...init?.headers,
        },
      }, controller);

      if (response.ok) {
        clearTimeout(timeout);
        return response;
      }

      if (attempt >= retries || !shouldRetryStatus(response.status)) {
        const body = await response.text();
        clearTimeout(timeout);
        throw buildError(response.status, rawUrl, body);
      }

      const retryDelay = computeRetryDelay(attempt, response.headers.get('retry-after'));
      clearTimeout(timeout);
      await delay(retryDelay);
    } catch (error) {
      clearTimeout(timeout);
      lastError = error;

      if (attempt >= retries) {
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

  throw new Error(`Request failed for ${rawUrl}`);
}

export async function fetchJsonWithPolicy<T>(rawUrl: string, init?: RequestInit, options?: FetchWithPolicyOptions) {
  const response = await fetchWithPolicy(rawUrl, init, {
    ...options,
    headers: {
      accept: 'application/json',
      ...options?.headers,
    },
  });

  return (await response.json()) as T;
}

export async function fetchTextWithPolicy(rawUrl: string, init?: RequestInit, options?: FetchWithPolicyOptions) {
  const response = await fetchWithPolicy(rawUrl, init, {
    ...options,
    headers: {
      accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      ...options?.headers,
    },
  });

  return {
    body: await response.text(),
    contentType: response.headers.get('content-type') ?? '',
    ok: response.ok,
    status: response.status,
  };
}
