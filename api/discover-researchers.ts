import { discoverAcademicProfessors } from '../server/discovery.js';
import { isSupportedCountryCode } from '../src/lib/countries.js';
import { getPreferencePreset } from '../src/lib/profile-config.js';
import type { StudentProfile } from '../src/types.js';

const maxBody = 12_000;

function sanitizeProfile(input: unknown): StudentProfile | null {
  if (!input || typeof input !== 'object') return null;
  const value = input as Record<string, unknown>;
  const stringList = (raw: unknown) => Array.isArray(raw)
    ? raw.filter((x): x is string => typeof x === 'string').slice(0, 20).map(x => x.trim().slice(0, 80))
    : [];
  if (typeof value.field !== 'string' || typeof value.researchInterests !== 'string'
    || !value.field.trim() || !value.researchInterests.trim()
    || value.field.length > 120 || value.researchInterests.length > 4000) return null;

  return {
    id: 'guest',
    name: 'Guest',
    field: value.field.trim(),
    researchInterests: value.researchInterests.trim(),
    methods: stringList(value.methods),
    interestTags: stringList(value.interestTags),
    preferredCountries: stringList(value.preferredCountries).filter(isSupportedCountryCode),
    careerGoal: 'Academic',
    preferences: getPreferencePreset('balanced').weights,
  };
}

export async function fetch(request: Request): Promise<Response> {
  const reply = (data: object, status = 200, headers: Record<string, string> = {}) =>
    Response.json(data, { status, headers: { 'cache-control': 'no-store', ...headers } });
  if (request.method !== 'POST') return reply({ error: 'Use POST to search.' }, 405, { Allow: 'POST' });
  if (Number(request.headers.get('content-length')) > maxBody) return reply({ error: 'Search profile is too large.' }, 413);
  let profile: StudentProfile | null;
  try {
    const body = await request.text();
    if (new TextEncoder().encode(body).length > maxBody) return reply({ error: 'Search profile is too large.' }, 413);
    profile = sanitizeProfile(JSON.parse(body)?.studentProfile);
  } catch {
    return reply({ error: 'A valid research profile is required.' }, 400);
  }
  if (!profile) return reply({ error: 'A discipline and research interests are required.' }, 400);
  try {
    const { professors, discoveryMeta, partial } = await discoverAcademicProfessors(profile, { publicGuest: true });
    const visible = professors.slice(0, 10);
    return reply({ professors: visible, discoveryMeta: { ...discoveryMeta, resultCount: visible.length }, partial });
  } catch {
    return reply({ error: 'Researcher search is temporarily unavailable.' }, 503);
  }
}

export default { fetch };
