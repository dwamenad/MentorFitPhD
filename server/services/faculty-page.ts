import type { SourcePreview } from '../../src/lib/mentor-engine.js';
import { readThroughCache } from './cache.js';
import { fetchJsonWithPolicy, fetchTextWithPolicy } from './http.js';

const FACULTY_PAGE_TTL_MS = 24 * 60 * 60 * 1000;

function decodeEntities(value: string) {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripTags(value: string) {
  return decodeEntities(value.replace(/<[^>]+>/g, ' '));
}

function matchFirst(html: string, pattern: RegExp) {
  const match = html.match(pattern);
  return match?.[1] ? stripTags(match[1]) : undefined;
}

export function inferSourceTypeFromUrl(rawUrl: string): SourcePreview['sourceType'] {
  const url = new URL(rawUrl);
  if (url.hostname === 'scholar.google.com') {
    return 'Google Scholar';
  }
  if (/^(www\.)?orcid\.org$/.test(url.hostname)) {
    return 'ORCID';
  }
  if (/lab|labs|center|centre|group|institute/.test(url.pathname)) {
    return 'Lab Page';
  }
  if (/faculty|people|person|staff|profile/.test(url.pathname)) {
    return 'Faculty Page';
  }
  return 'Personal Website';
}

export async function fetchSourcePreview(rawUrl: string): Promise<SourcePreview> {
  const sourceType = inferSourceTypeFromUrl(rawUrl);

  return readThroughCache<SourcePreview>({
    namespace: 'faculty-page-preview-v2',
    shouldCache: preview => preview.fetched,
    key: rawUrl,
    ttlMs: FACULTY_PAGE_TTL_MS,
    loader: async () => {
      try {
        if (sourceType === 'ORCID') {
          const id = new URL(rawUrl).pathname.match(/^\/(\d{4}-\d{4}-\d{4}-\d{3}[\dX])\/?$/i)?.[1];
          if (!id) throw Object.assign(new Error('Invalid ORCID'), { status: 404 });
          type Name = Record<string, { value?: string } | null>;
          const person = await fetchJsonWithPolicy<{ name?: Name }>(
            `https://pub.orcid.org/v3.0/${id}/person`, undefined, { retries: 1 },
          );
          const name = person.name;
          const title = name?.['credit-name']?.value ||
            [name?.['given-names']?.value, name?.['family-name']?.value].filter(Boolean).join(' ');
          if (!title) throw Object.assign(new Error('No public name'), { status: 404 });
          return {
            title, retrievedAt: new Date().toISOString(), headings: [], fetched: true, sourceType, sourceReliability: 0.78,
            fetchNote: 'Public ORCID name only. Affiliation, publications and openings were not checked.',
          };
        }
        const body = await fetchTextWithPolicy(rawUrl);
        const headings = Array.from(body.matchAll(/<h[1-2][^>]*>([\s\S]*?)<\/h[1-2]>/gi))
          .map((match) => stripTags(match[1]))
          .filter(Boolean)
          .slice(0, 4);

        const title = matchFirst(body, /<title[^>]*>([\s\S]*?)<\/title>/i);
        const description =
          matchFirst(body, /<meta[^>]+name=["']description["'][^>]+content=["']([\s\S]*?)["'][^>]*>/i) ??
          matchFirst(body, /<meta[^>]+property=["']og:description["'][^>]+content=["']([\s\S]*?)["'][^>]*>/i);

        if (!title && !description && !headings.length) throw new Error('No readable metadata.');
        const ids = new Set(Array.from(body.matchAll(/https?:\/\/orcid\.org\/(\d{4}-\d{4}-\d{4}-\d{3}[\dX])/gi),m=>m[1]));
        return { title, linkedOrcid:ids.size===1?[...ids][0]:undefined, retrievedAt: new Date().toISOString(), description, headings, fetched: true, sourceType, sourceReliability: 0.78 };
      } catch (error) {
        const status = (error as { status?: number })?.status;
        const timeout = error instanceof Error && ['AbortError', 'TimeoutError'].includes(error.name);
        const failureStatus = timeout ? 504 : status === 404 || status === 429 ? status : 503;
        const fetchNote = timeout ? 'Source timed out. Retry or use another page.'
          : status === 404 ? 'Source not found. Check the profile URL.'
          : status === 429 ? 'Source rate limit reached. Retry later.'
          : 'Source unavailable. Try another public page.';
        return {
          headings: [],
          fetched: false,
          fetchNote, failureStatus,
          sourceType,
          sourceReliability: 0.28,
        };
      }
    },
  });
}
