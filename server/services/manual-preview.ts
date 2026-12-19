import { buildProfessorProfile, computeMatch, type SourcePreview } from '../../src/lib/mentor-engine.js';
import type { StudentProfile } from '../../src/types.js';
import { fetchSourcePreview } from './faculty-page.js';
import { assertSafeExternalUrl } from './http.js';

export function validProfile(value: unknown): value is StudentProfile {
  const p = value as Partial<StudentProfile> | null;
  const strings = (items: unknown) => Array.isArray(items) && items.every(item => typeof item === 'string');
  return Boolean(p && [p.id, p.name, p.field, p.researchInterests].every(v => typeof v === 'string' && v.trim())
    && strings(p.methods) && (p.interestTags == null || strings(p.interestTags))
    && (p.preferredCountries == null || strings(p.preferredCountries))
    && p.preferences && typeof p.preferences === 'object' && !Array.isArray(p.preferences)
    && Object.values(p.preferences).every(Number.isFinite));
}

export async function manualPreview(url: string, profile: StudentProfile, fixture?: SourcePreview) {
  let parsed: URL;
  try {
    if (url.length > 2048) throw new Error();
    parsed = await assertSafeExternalUrl(url);
    parsed.hash = '';
  } catch {
    return { status: 400, body: { error: 'Check the public profile URL or try another source.' } };
  }
  const preview = fixture ?? await fetchSourcePreview(parsed.href);
  if (!preview.fetched) {
    const status = preview.failureStatus ?? 503;
    return { status, body: { error: preview.fetchNote, ...(status === 404 && { code: 'SOURCE_NOT_FOUND' }) } };
  }
  const professor = buildProfessorProfile(parsed.href, preview, profile);
  professor.retrievedAt = preview.retrievedAt;
  const match = computeMatch(profile, professor, preview);
  return { status: 200, body: { professor, match, preview } };
}
