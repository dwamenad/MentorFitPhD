import type { AwardResult } from './award-records';
import type { AuthConfig, AuthUser, DiscoveryMeta, MatchResult, Professor, ReadinessReport, StudentProfile, WorkspaceState } from '../types';

export type DiscoverResponse = {
  leads?: Professor[];
  professors?: Professor[];
  discoveryMeta?: DiscoveryMeta;
  partial?: boolean;
  error?: string;
};

export type SessionResponse = {
  user: AuthUser | null;
  workspace: WorkspaceState | null;
  authConfig: AuthConfig;
  error?: string;
};

export type CheckoutStatusResponse = {
  status?: string | null;
  paymentStatus?: string | null;
  subscriptionStatus?: string | null;
  error?: string;
};

export type ManualIngestPreview = {
  title?: string;
  description?: string;
  headings: string[];
  fetched: boolean;
  fetchNote?: string;
  sourceType: Professor['sourceType'];
  sourceReliability: number;
};

export type IngestResponse = {
  professor?: Professor;
  match?: MatchResult;
  preview?: ManualIngestPreview;
  error?: string;
};

const failures: Record<number, string> = {
  400: 'Check the information you entered.',
  401: 'Sign in to continue.',
  403: 'Access denied.',
  404: 'No matching record was found.',
  408: 'Request timed out. Try again.',
  429: 'Rate limit reached. Wait before trying again.',
  504: 'Request timed out. Try again.',
};
const unavailable = 'Service unavailable. Try again later.';

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const timeout = AbortSignal.timeout(path.endsWith('discover-researchers') ? 120_000 : 30_000);
  const signal = init.signal ? AbortSignal.any([timeout, init.signal]) : timeout;
  for (let attempt = 0; ; attempt++) {
    let response: Response;
    try {
      response = await fetch(path, { ...init, signal });
    } catch {
      if (init.signal?.aborted) throw init.signal.reason;
      throw new Error(timeout.aborted ? failures[408] : unavailable);
    }
    if (!init.method && !attempt && [502, 503, 504].includes(response.status)) {
      await response.body?.cancel();
      await new Promise(resolve => setTimeout(resolve, 350));
      continue;
    }
    if (response.status === 429) {
      await response.body?.cancel();
      throw Object.assign(new Error(failures[429]), { name: 'RateLimitError' });
    }
    const json = /^application\/json(?:;|$)/i.test(response.headers.get('content-type') ?? '');
    if (!json) throw new Error(response.status === 404 ? unavailable : failures[response.status] ?? unavailable);
    const payload = await response.json().catch(() => null);
    if (timeout.aborted) throw new Error(failures[408]);
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error(unavailable);
    if (!response.ok || payload.error) {
      const message = response.status < 500 && typeof payload.error === 'string' ? payload.error : undefined;
      throw new Error(message || failures[response.status] || unavailable);
    }
    return payload as T;
  }
}

export function findSupervisors(query:string,discipline:string,selected:string[],signal:AbortSignal) {
  return request<{records:import('./faculty-index').Supervisor[]}>('/api/faculty-index',{
    method:'POST',signal,headers:{'content-type':'application/json'},
    body:JSON.stringify({mode:'topic',query,discipline,selected}),
  });
}

export function searchFaculty(input: {indexFilters?:StudentProfile['indexFilters']; country:string; mode?:'schools'|'people'|'suggest'; grants?:boolean; unit?:string; query:string; institution:string; doctoral:boolean; historical:boolean; offset:number}, signal: AbortSignal) {
  return request<import('./faculty-index').FacultyPage>('/api/faculty-index', {
    method: 'POST', signal, headers: { 'content-type':'application/json' }, body: JSON.stringify(input),
  });
}

export async function fetchSession() {
  return request<SessionResponse>('/api/auth/me');
}

export async function fetchReadinessReport() {
  return request<ReadinessReport>('/api/readiness');
}

export async function discoverResearchers(studentProfile: StudentProfile, signal?: AbortSignal, expanded = false, publications=false, page=0) {
  const payload = await request<DiscoverResponse>('/api/discover-researchers', {
    signal,
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ studentProfile, expanded, ...(page?{page}:{}), ...(publications?{publications:true}:{}) }),
  });

  if (!Array.isArray(payload.professors)) throw new Error(unavailable);
  return payload;
}

export async function ingestProfessorUrl(url: string, studentProfile: StudentProfile, signal?: AbortSignal, selection?: import('./faculty-index').Supervisor, enrich=false) {
  const payload = await request<IngestResponse>('/api/ingest-profile', {
    signal,
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ url, studentProfile, selection, enrich }),
  });
  if (!payload.professor || !payload.match) {
    throw new Error(payload.error ?? 'Unable to evaluate that professor URL.');
  }

  return payload as Required<Pick<IngestResponse, 'professor' | 'match'>> & IngestResponse;
}

export async function signup(name: string, email: string, password: string) {
  const payload = await request<SessionResponse>('/api/auth/signup', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name, email, password }),
  });

  return payload;
}

export async function login(email: string, password: string) {
  const payload = await request<SessionResponse>('/api/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });

  return payload;
}

export async function logout() {
  await request('/api/auth/logout', { method: 'POST' });
}

export async function saveWorkspace(workspace: WorkspaceState, ownerId: string, signal: AbortSignal) {
  const payload = await request<{ workspace?: WorkspaceState; user?: AuthUser; error?: string }>('/api/workspace', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    signal,
    body: JSON.stringify({ workspace, ownerId }),
  });

  return payload;
}

export async function createCheckoutSession() {
  const payload = await request<{ url?: string; error?: string }>('/api/billing/create-checkout-session', { method: 'POST' });
  if (!payload.url) {
    throw new Error(payload.error ?? 'Unable to start Stripe checkout.');
  }

  return payload.url;
}

export async function readCheckoutStatus(sessionId: string) {
  return request<CheckoutStatusResponse>(`/api/billing/checkout-status?sessionId=${encodeURIComponent(sessionId)}`);
}

export function fetchAwards(fullName: string, institution: string, signal: AbortSignal, refresh = false) {
  return request<{ sources?: AwardResult[] }>('/api/advisor-awards', {
    method: 'POST', signal,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ fullName, institution, refresh: refresh || undefined }),
  });
}
