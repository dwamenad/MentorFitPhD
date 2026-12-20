import type { AwardRecord, AwardResult, AwardSource } from '../../src/lib/award-records.js';

export type AwardTarget = { fullName: string; institution: string };
interface AwardProvider {
  source: AwardSource;
  load: () => Promise<AwardResult>;
}

function dollars(value: unknown) {
  const n = typeof value === 'number' ? value : typeof value === 'string' && /^\d+(\.\d{1,2})?$/.test(value) ? Number(value) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

type Row = Record<string, unknown>;

const endpoint = {
  nih: 'https://api.reporter.nih.gov/v2/projects/search',
  nsf: 'https://api.nsf.gov/services/v1/awards.json',
};
const ttl = 6 * 60 * 60 * 1_000;
const cache = new Map<string, { started: number; expires: number; result: Promise<AwardResult[]> }>();
let lastNihStart = 0;

const str = (value: unknown) => typeof value === 'string' ? value.trim().slice(0, 400) : '';
const obj = (value: unknown): Row => value && typeof value === 'object' ? value as Row : {};
const rows = (value: unknown) => Array.isArray(value) ? value.map(obj) : [];
const normalize = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
const person = (s: string) => normalize(s)
  .replace(/^(dr|prof)\.?\s+/, '').replace(/[, ]+(jr|sr|ii|iii|iv)\.?$/, '')
  .replace(/['’]/g, '').replace(/[^\p{L}\s-]/gu, ' ').trim().split(/\s+/).filter(Boolean);
const orgKey = (s: string) => normalize(s)
  .replace(/\buniv\b/g, 'university').replace(/\bthe\b/g, ' ')
  .replace(/&/g, ' and ').replace(/[^\p{L}\d]+/gu, ' ').trim();

// Exact normalized institution and first/last names; conflicting middle names never match.
function nameMatches(expected: string, listed: string) {
  const a = person(expected);
  const b = person(listed);
  if (a.length < 2 || b.length < 2 || a[0] !== b[0] || a.at(-1) !== b.at(-1)) return false;
  const am = a.slice(1, -1);
  const bm = b.slice(1, -1);
  return !am.length || !bm.length || (am.length === bm.length &&
    am.every((n, i) => n === bm[i] || (n[0] === bm[i][0] && Math.min(n.length, bm[i].length) === 1)));
}

function date(value: unknown) {
  const input = str(value);
  const iso = /^(\d{4}-\d{2}-\d{2})(?:T|$)/.exec(input)?.[1];
  const us = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(input);
  const parsed = iso ?? (us ? `${us[3]}-${us[1]}-${us[2]}` : null);
  return parsed && Number.isFinite(Date.parse(parsed)) && new Date(parsed).toISOString().startsWith(parsed) ? parsed : null;
}

function summarize(source: AwardSource, candidates: Array<AwardRecord & { identity: string; recency: number }>): AwardResult {
  if (new Set(candidates.map(award => award.identity).filter(Boolean)).size > 1)
    return { source, status: 'ambiguous', awards: [] };
  const awards: AwardRecord[] = [];
  const seen = new Set<string>();
  for (const award of candidates.sort((a, b) => b.recency - a.recency)) {
    if (seen.has(award.id)) continue;
    seen.add(award.id);
    const { identity, recency, ...record } = award;
    awards.push(record);
    if (awards.length >= 5) break;
  }
  return { source, status: awards.length ? 'matched' : 'no-match', awards };
}

export function matchNih(data: unknown, target: AwardTarget): AwardResult {
  if (!Array.isArray(obj(data).results)) throw new Error('Invalid NIH response');
  return summarize('nih', rows(obj(data).results).flatMap(row => {
    const institution = str(obj(row.organization).org_name);
    const id = str(row.core_project_num);
    const title = str(row.project_title);
    const application = Number(row.appl_id);
    if (!/^[a-z0-9-]+$/i.test(id) || !title || orgKey(institution) !== orgKey(target.institution) || !Number.isSafeInteger(application) || application <= 0) return [];
    const startDate = date(row.project_start_date);
    const endDate = date(row.project_end_date);
    if (startDate && endDate && startDate > endDate) return [];
    const budgetStart = date(row.budget_start);
    const budgetEnd = date(row.budget_end);
    const validBudget = !budgetStart || !budgetEnd || budgetStart <= budgetEnd;
    return rows(row.principal_investigators).flatMap(pi => {
      const listed = str(pi.full_name) || [pi.first_name, pi.middle_name, pi.last_name].map(str).filter(Boolean).join(' ');
      if (!nameMatches(target.fullName, listed)) return [];
      return [{ id, title, institution, startDate, endDate, role: pi.is_contact_pi === true ? 'Contact PI' as const : 'Listed PI' as const,
        amountUSD: dollars(row.award_amount), fiscalYear: Number(row.fiscal_year) || undefined,
        budgetStart: validBudget ? budgetStart : null, budgetEnd: validBudget ? budgetEnd : null,
        url: `https://reporter.nih.gov/project-details/${application}`, identity: pi.profile_id ? String(pi.profile_id) : '',
        recency: (Number(row.fiscal_year) || 0) * 1e9 + application }];
    });
  }));
}

export function matchNsf(data: unknown, target: AwardTarget, minEndDate: string): AwardResult {
  const response = obj(obj(data).response);
  if (!Array.isArray(response.award)) throw new Error('Invalid NSF response');
  return summarize('nsf', rows(response.award).flatMap(row => {
    const institution = [str(row.awardeeName), str(row.awardee)].find(s => orgKey(s) === orgKey(target.institution));
    const id = str(row.id);
    const title = str(row.title);
    if (!institution || !/^\d{6,10}$/.test(id) || !title) return [];
    const startDate = date(row.startDate);
    const endDate = date(row.expDate);
    if (!endDate || endDate < minEndDate || (startDate && startDate > endDate)) return [];
    const pi = str(row.pdPIName);
    const co = (Array.isArray(row.coPDPI) ? row.coPDPI : []).map(str)
      .map(entry => entry.replace(/\s+\S+@\S+.*$/, '').trim());
    const listed = nameMatches(target.fullName, pi) ? pi : co.find(name => nameMatches(target.fullName, name));
    if (!listed || co.filter(name => nameMatches(target.fullName, name)).length > 1) return [];
    return [{ id, title, institution, startDate, endDate, role: listed === pi ? 'PI' as const : 'Co-PI' as const,
      amountUSD: dollars(row.estimatedTotalAmt),
      url: `https://www.nsf.gov/awardsearch/showAward?AWD_ID=${id}`, identity: person(listed).join(' '), recency: Number(endDate.replace(/-/g, '')) }];
  }));
}

export function validAwardTarget(input: unknown): AwardTarget | null {
  const value = obj(input);
  const fullName = str(value.fullName);
  const institution = str(value.institution);
  if (fullName.length < 3 || fullName.length > 120 || institution.length < 4 || institution.length > 200
    || !/^[\p{L}\p{M} .,ʼ’'-]+$/u.test(fullName)
    || person(fullName).length < 2 || !orgKey(institution)) return null;
  return { fullName, institution };
}

async function request(url: string, init?: RequestInit) {
  const response = await fetch(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(6_500) });
  if (!response.ok) throw new Error('Award source unavailable');
  return response.json() as Promise<unknown>;
}

export async function findAwardRecords(target: AwardTarget, refresh = false): Promise<AwardResult[]> {
  const key = JSON.stringify([person(target.fullName), orgKey(target.institution)]);
  const now = Date.now();
  const cached = cache.get(key);
  if (cached && cached.expires > now && (!refresh || cached.started + 10_000 > now)) return cached.result;
  cache.delete(key);
  if (cache.size >= 300) cache.delete(cache.keys().next().value!);
  const names = person(target.fullName);
  const first = names[0], last = names.at(-1)!;
  const dateNow = new Date(now);
  const fiscalYear = dateNow.getUTCFullYear() + (dateNow.getUTCMonth() >= 9 ? 1 : 0);
  const minNsfDate = new Date(Date.UTC(dateNow.getUTCFullYear() - 4, 0, 1)).toISOString().slice(0, 10);

  const providers: AwardProvider[] = [
    { source: 'nih', load: async () => {
        // RePORTER asks clients to stay at one request per second. Avoid an unbounded queue.
        const delay = Math.max(lastNihStart + 1_050 - Date.now(), 0);
        if (delay > 2_200) throw new Error('NIH pacing limit');
        lastNihStart = Date.now() + delay;
        if (delay) await new Promise(resolve => setTimeout(resolve, delay));
        const data = await request(endpoint.nih, { method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ criteria: {
            pi_names: [{ first_name: first, last_name: last }],
            org_names: [target.institution],
            fiscal_years: Array.from({ length: 5 }, (_, i) => fiscalYear - i),
          }, include_fields: ['ApplId', 'CoreProjectNum', 'ProjectTitle', 'Organization', 'PrincipalInvestigators',
            'ProjectStartDate', 'ProjectEndDate', 'FiscalYear', 'BudgetStart', 'BudgetEnd', 'AwardAmount'], limit: 100 }) });
        return { ...matchNih(data, target), partial: rows(obj(data).results).length >= 100 };
    } },
    { source: 'nsf', load: async () => {
      const params = new URLSearchParams({ piFirstName: first, piLastName: last, awardeeName: target.institution, rpp: '25' });
      const data = await request(`${endpoint.nsf}?${params}`);
      return { ...matchNsf(data, target, minNsfDate), partial: rows(obj(obj(data).response).award).length >= 25 };
    } },
  ];
  const result = Promise.all(providers.map(async ({ source, load }): Promise<AwardResult> => {
    try {
      return { ...await load(), checkedAt: new Date().toISOString() };
    } catch {
      return { source, status: 'unavailable', awards: [], checkedAt: new Date().toISOString() };
    }
  }));
  const entry = { expires: now + ttl, result, started: now };
  cache.set(key, entry);
  void result.then(records => {
    if (records.some(r => r.partial || r.status !== 'matched')) entry.expires = Date.now() + 15 * 60_000;
    if (records.some(r => r.status === 'unavailable') && cache.get(key) === entry) entry.expires = Date.now() + 10_000;
  });
  return result;
}
