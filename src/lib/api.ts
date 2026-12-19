import type { AuthConfig, AuthUser, DiscoveryMeta, MatchResult, Professor, ReadinessReport, StudentProfile, WorkspaceState } from '../types';

export type DiscoverResponse = {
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

async function parseJson<T>(response: Response) {
  return (await response.json()) as T;
}

export async function fetchSession() {
  const response = await fetch('/api/auth/me');
  return parseJson<SessionResponse>(response);
}

export async function fetchReadinessReport() {
  const response = await fetch('/api/readiness');
  return parseJson<ReadinessReport>(response);
}

export async function discoverResearchers(studentProfile: StudentProfile) {
  try {
    const response = await fetch('/api/discover-researchers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ studentProfile }),
    });
    if (!response.ok) throw new Error();
    const payload = await parseJson<DiscoverResponse>(response);
    if (!Array.isArray(payload?.professors)) throw new Error();
    return payload;
  } catch {
    throw new Error('Researcher search is temporarily unavailable. Your profile is saved.');
  }
}

export async function ingestProfessorUrl(url: string, studentProfile: StudentProfile) {
  const response = await fetch('/api/ingest-profile', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ url, studentProfile }),
  });

  const payload = await parseJson<IngestResponse>(response);
  if (!response.ok || !payload.professor || !payload.match) {
    throw new Error(payload.error ?? 'Unable to evaluate that professor URL.');
  }

  return payload as Required<Pick<IngestResponse, 'professor' | 'match'>> & IngestResponse;
}

export async function signup(name: string, email: string, password: string) {
  const response = await fetch('/api/auth/signup', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name, email, password }),
  });

  const payload = await parseJson<SessionResponse>(response);
  if (!response.ok) {
    throw new Error(payload.error ?? 'Unable to create account.');
  }

  return payload;
}

export async function login(email: string, password: string) {
  const response = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });

  const payload = await parseJson<SessionResponse>(response);
  if (!response.ok) {
    throw new Error(payload.error ?? 'Unable to sign in.');
  }

  return payload;
}

export async function logout() {
  await fetch('/api/auth/logout', { method: 'POST' });
}

export async function saveWorkspace(workspace: WorkspaceState) {
  const response = await fetch('/api/workspace', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ workspace }),
  });

  const payload = await parseJson<{ workspace?: WorkspaceState; user?: AuthUser; error?: string }>(response);
  if (!response.ok) {
    throw new Error(payload.error ?? 'Unable to sync workspace.');
  }

  return payload;
}

export async function createCheckoutSession() {
  const response = await fetch('/api/billing/create-checkout-session', { method: 'POST' });
  const payload = await parseJson<{ url?: string; error?: string }>(response);
  if (!response.ok || !payload.url) {
    throw new Error(payload.error ?? 'Unable to start Stripe checkout.');
  }

  return payload.url;
}

export async function readCheckoutStatus(sessionId: string) {
  const response = await fetch(`/api/billing/checkout-status?sessionId=${encodeURIComponent(sessionId)}`);
  return parseJson<CheckoutStatusResponse>(response);
}
