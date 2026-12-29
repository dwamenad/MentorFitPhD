import 'dotenv/config';
import { directoryDiscovery } from './server/faculty/research';
import { queryFaculty } from './server/faculty/query';

import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { cacheStats, clearCacheStats } from './server/services/cache';

import express from 'express';
import { createServer as createViteServer } from 'vite';

import { findAwardRecords, validAwardTarget } from './server/services/award-records';

import { buildAuthUser, createLoginSession, destroyLoginSession, getAppUrl, getAuthConfig, getCurrentUser, getGoogleState, hashPassword, isStrongEnoughPassword, setGoogleState, clearGoogleState, verifyPassword } from './server/services/auth';
import { createCheckoutSession, constructWebhookEvent, handleWebhookEvent, readCheckoutSession } from './server/services/billing';
import { validProfile as isStudentProfile, manualPreview } from './server/services/manual-preview';
import { errorCodes as codes } from './server/services/guest-api';
import { buildGoogleAuthUrl, exchangeGoogleCode, isGoogleOAuthConfigured } from './server/services/google-oauth';
import { buildReadinessReport } from './server/services/readiness';
import { runEvaluationSuite } from './server/services/evaluation';
import { runPrecomputeIndex, startPrecomputeScheduler } from './server/services/precompute';
import { createPasswordUser, getWorkspace, initializePersistence, saveWorkspace, type StoredUser, upsertGoogleUser, findUserByEmail } from './server/services/store';
import { assertLaunchEnvironment, isProductionLikeEnv } from './server/services/env';
import { corsAndOriginGuard, jsonErrorHandler, rateLimit } from './server/services/middleware';
import { logEvent } from './server/services/logger';
import { MAX_COMPARISON_SIZE, normalizeWorkspaceState } from './src/lib/workspace';
import type { AuthConfig, AuthUser, Professor, StudentProfile, WorkspaceState } from './src/types';

type SessionResponse = {
  user: AuthUser | null;
  workspace: WorkspaceState | null;
  authConfig: AuthConfig;
  error?: string;
};

function isProfessorArray(value: unknown): value is Professor[] {
  return Array.isArray(value) && value.every((entry) => {
    if (!entry || typeof entry !== 'object') {
      return false;
    }

    const candidate = entry as Partial<Professor>;
    return typeof candidate.id === 'string'
      && typeof candidate.fullName === 'string'
      && typeof candidate.institution === 'string'
      && typeof candidate.department === 'string'
      && Boolean(candidate.urls && typeof candidate.urls === 'object')
      && Array.isArray(candidate.publications)
      && candidate.publications.every((publication) => Boolean(
        publication
        && typeof publication.id === 'string'
        && typeof publication.title === 'string'
        && typeof publication.year === 'number'
        && Array.isArray(publication.keywords)
        && Array.isArray(publication.methods),
      ));
  });
}

function normalizeWorkspaceInput(value: unknown) {
  if (!value || typeof value !== 'object') {
    return null;
  }

  const candidate = value as Partial<WorkspaceState>;

  if (candidate.studentProfile != null && !isStudentProfile(candidate.studentProfile)) {
    return null;
  }

  if (candidate.comparisonIds != null && (!Array.isArray(candidate.comparisonIds)
    || !candidate.comparisonIds.every(id => typeof id === 'string')
    || new Set(candidate.comparisonIds).size > MAX_COMPARISON_SIZE)) {
    return null;
  }

  if (!isProfessorArray(candidate.professors)) {
    return null;
  }

  return normalizeWorkspaceState({
    studentProfile: isStudentProfile(candidate.studentProfile) ? candidate.studentProfile : null,
    professors: candidate.professors,
    matches: Array.isArray(candidate.matches) ? candidate.matches : [],
    discoveryMeta: candidate.discoveryMeta ?? null,
    shortlistIds: Array.isArray(candidate.shortlistIds) ? candidate.shortlistIds.filter((id): id is string => typeof id === 'string') : [],
    comparisonIds: Array.isArray(candidate.comparisonIds) ? candidate.comparisonIds.filter((id): id is string => typeof id === 'string') : [],
    updatedAt: typeof candidate.updatedAt === 'string' ? candidate.updatedAt : undefined,
  });
}

async function buildSessionResponse(user: StoredUser | null): Promise<SessionResponse> {
  const authConfig = getAuthConfig();

  if (!user) {
    return {
      user: null,
      workspace: null,
      authConfig,
    };
  }

  const workspace = await getWorkspace(user.id);

  return {
    user: buildAuthUser(user, workspace),
    workspace,
    authConfig,
  };
}

function buildRedirectUrl(params: Record<string, string>) {
  const url = new URL(getAppUrl());

  Object.entries(params).forEach(([key, value]) => {
    url.searchParams.set(key, value);
  });

  return url.toString();
}

async function requireUser(req: express.Request, res: express.Response) {
  const user = await getCurrentUser(req);
  if (!user) {
    res.status(401).json({ error: 'Sign in to access this feature.' });
    return null;
  }

  return user;
}

function asyncRoute(handler: (req: express.Request, res: express.Response, next: express.NextFunction) => Promise<unknown>): express.RequestHandler {
  return (req, res, next) => {
    void Promise.resolve(handler(req, res, next)).catch(next);
  };
}

async function startServer() {
  assertLaunchEnvironment();
  if (isProductionLikeEnv() && process.env.MENTORFIT_API_TEST_MODE === 'true') {
    throw new Error('API fixtures are disabled in production.');
  }
  await initializePersistence();

  const app = express();
  const PORT = Number(process.env.PORT ?? 3000);

  app.use((req, res, next) => {
    const requestId = randomBytes(16).toString('hex');
    res.setHeader('X-Request-Id', requestId);
    if (!/^\/api(?:\/|$)/i.test(req.path)) return next();
    const start = performance.now();
    const discovery = req.path === '/api/discover-researchers';
    if (discovery) clearCacheStats();
    res.setHeader('Cache-Control', 'no-store');
    const json = res.json.bind(res);
    res.json = body => {
      const ok = res.statusCode < 400;
      const code = ok ? {} : { code: body.code ?? codes[res.statusCode] ?? 'SERVICE_UNAVAILABLE' };
      return json({ ...body, ...code, ok, requestId });
    };
    res.on('finish', () => {
      void logEvent('http.request', {
        requestId, method: req.method, route: req.route?.path ?? 'unmatched',
        statusCode: res.statusCode, latencyMs: Math.round(performance.now() - start),
        ...(discovery && { cacheHits: cacheStats.hits, cacheMisses: cacheStats.misses }),
      });
    });
    next();
  });

  app.use(corsAndOriginGuard);
  app.use(rateLimit);

  app.post('/api/billing/webhook', express.raw({ type: 'application/json' }), asyncRoute(async (req, res) => {
    try {
      const signature = req.headers['stripe-signature'];
      const event = constructWebhookEvent(req.body as Buffer, typeof signature === 'string' ? signature : undefined);
      const result = await handleWebhookEvent(event);
      await logEvent('stripe.webhook.processed', { eventId: event.id, eventType: event.type, duplicate: result.duplicate });
      res.json({ received: true });
    } catch (error) {
      await logEvent('stripe.webhook.rejected', { reason: 'Invalid webhook payload.' }, 'warn');
      res.status(400).json({ error: 'Invalid webhook payload.' });
    }
  }));

  app.use(express.json({ limit: '1mb' }));
  app.use(jsonErrorHandler);

  app.post('/api/faculty-index', asyncRoute(async (req, res) => {
    const result = await queryFaculty(req.body);
    res.status(result.status).json(result.body);
  }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.get('/api/readiness', (_req, res) => {
    void buildReadinessReport()
      .then((report) => res.json(report))
      .catch((error) => {
        void logEvent('readiness.failed', { reason: 'Readiness failed.' }, 'error');
        res.status(500).json({ error: 'Readiness check failed.' });
      });
  });

  app.get('/api/evaluation/run', (_req, res) => {
    try {
      res.json(runEvaluationSuite());
    } catch (error) {
      res.status(500).json({ error: 'Evaluation failed.' });
    }
  });

  if (!isProductionLikeEnv()) {
    app.post('/api/precompute/run', asyncRoute(async (_req, res) => {
      const results = await runPrecomputeIndex();
      res.json({ status: 'success', results });
    }));
  }

  app.get('/api/auth/me', asyncRoute(async (req, res) => {
    const user = await getCurrentUser(req);
    res.json(await buildSessionResponse(user));
  }));

  app.post('/api/auth/signup', asyncRoute(async (req, res) => {
    const { name, email, password } = req.body ?? {};

    if (typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'A display name is required.' });
    }

    if (typeof email !== 'string' || !email.includes('@')) {
      return res.status(400).json({ error: 'A valid email is required.' });
    }

    if (typeof password !== 'string' || !isStrongEnoughPassword(password)) {
      return res.status(400).json({ error: 'Passwords must be at least 8 characters.' });
    }

    try {
      const passwordHash = await hashPassword(password);
      const user = await createPasswordUser({
        name,
        email,
        passwordHash,
      });

      await createLoginSession(res, user.id);
      await logEvent('auth.signup.success', { userId: user.id, provider: 'password' });
      res.status(201).json(await buildSessionResponse(user));
    } catch (error) {
      const message = 'Unable to create that account.';
      await logEvent('auth.signup.failed', { emailDomain: typeof email === 'string' ? email.split('@')[1] : undefined, reason: message }, 'warn');
      res.status(400).json({ error: message });
    }
  }));

  app.post('/api/auth/login', asyncRoute(async (req, res) => {
    const { email, password } = req.body ?? {};

    if (typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const user = await findUserByEmail(email);
    if (!user) {
      await logEvent('auth.login.failed', { reason: 'email_not_found' }, 'warn');
      return res.status(401).json({ error: 'No account matched that email.' });
    }

    if (!user.passwordHash) {
      await logEvent('auth.login.failed', { userId: user.id, reason: 'google_account' }, 'warn');
      return res.status(400).json({ error: 'This account uses Google sign-in. Continue with Google instead.' });
    }

    const isValidPassword = await verifyPassword(password, user.passwordHash);
    if (!isValidPassword) {
      await logEvent('auth.login.failed', { userId: user.id, reason: 'invalid_password' }, 'warn');
      return res.status(401).json({ error: 'Incorrect password.' });
    }

    await createLoginSession(res, user.id);
    await logEvent('auth.login.success', { userId: user.id, provider: 'password' });
    res.json(await buildSessionResponse(user));
  }));

  app.post('/api/auth/logout', asyncRoute(async (req, res) => {
    const user = await getCurrentUser(req);
    await destroyLoginSession(req, res);
    await logEvent('auth.logout', { userId: user?.id ?? null });
    res.json({ ok: true, authConfig: getAuthConfig() });
  }));

  app.get('/auth/google/start', (_req, res) => {
    if (!isGoogleOAuthConfigured()) {
      void logEvent('auth.google.unavailable', { reason: 'missing_credentials' }, 'warn');
      return res.redirect(buildRedirectUrl({ auth: 'google-unavailable' }));
    }

    const state = randomBytes(24).toString('hex');
    setGoogleState(res, state);
    res.redirect(buildGoogleAuthUrl(state));
  });

  app.get('/auth/google/callback', asyncRoute(async (req, res) => {
    if (typeof req.query.error === 'string') {
      clearGoogleState(res);
      await logEvent('auth.google.failed', { reason: req.query.error }, 'warn');
      return res.redirect(buildRedirectUrl({ auth: 'google-failed' }));
    }

    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const expectedState = getGoogleState(req);

    if (!state || !code || !expectedState || state !== expectedState) {
      clearGoogleState(res);
      await logEvent('auth.google.failed', { reason: 'state_mismatch' }, 'warn');
      return res.redirect(buildRedirectUrl({ auth: 'google-failed' }));
    }

    try {
      const profile = await exchangeGoogleCode(code);
      const user = await upsertGoogleUser(profile);
      clearGoogleState(res);
      await createLoginSession(res, user.id);
      await logEvent('auth.google.success', { userId: user.id });
      res.redirect(buildRedirectUrl({ auth: 'google-success' }));
    } catch (error) {
      clearGoogleState(res);
      await logEvent('auth.google.failed', { reason: 'google_exchange_failed' }, 'warn');
      res.redirect(buildRedirectUrl({ auth: 'google-failed' }));
    }
  }));

  app.get('/api/workspace', asyncRoute(async (req, res) => {
    const user = await requireUser(req, res);
    if (!user) {
      return;
    }

    try {
      const workspace = await getWorkspace(user.id);
      await logEvent('workspace.load.success', { userId: user.id });
      res.json({ workspace });
    } catch (error) {
      await logEvent('workspace.load.failed', { userId: user.id, reason: 'load_failed' }, 'error');
      res.status(500).json({ error: 'Unable to load workspace.' });
    }
  }));

  app.put('/api/workspace', asyncRoute(async (req, res) => {
    const user = await requireUser(req, res);
    if (!user) {
      return;
    }

    const workspace = normalizeWorkspaceInput(req.body?.workspace);
    if (!workspace) {
      return res.status(400).json({ error: 'A valid workspace payload is required.' });
    }

    // The cookie authorizes the user. This precondition rejects stale browser
    // writes after a different account has replaced the cookie in another tab.
    if (req.body.ownerId !== user.id) {
      return res.status(409).json({ error: 'Account changed. Reload before saving.' });
    }
    const expected = req.body.workspace.updatedAt;
    if (typeof expected !== 'string' || !Number.isFinite(Date.parse(expected))) {
      return res.status(409).json({ error: 'Reload the workspace before saving.' });
    }
    workspace.updatedAt = new Date(Math.max(Date.now(), Date.parse(expected) + 1)).toISOString();
    let savedWorkspace;
    try {
      savedWorkspace = await saveWorkspace(user.id, workspace, expected);
    } catch (error) {
      if (error instanceof Error && error.message === 'WORKSPACE_CONFLICT') {
        return res.status(409).json({ error: 'Another session updated this workspace. Local edits retained. Export before reloading.' });
      }
      throw error;
    }
    if (!savedWorkspace) {
      await logEvent('workspace.save.failed', { userId: user.id, reason: 'workspace_not_found' }, 'warn');
      return res.status(404).json({ error: 'Account workspace could not be found.' });
    }

    await logEvent('workspace.save.success', {
      userId: user.id,
      professorCount: savedWorkspace.professors.length,
      shortlistCount: savedWorkspace.shortlistIds.length,
      comparisonCount: savedWorkspace.comparisonIds.length,
    });
    res.json({
      workspace: savedWorkspace,
      user: buildAuthUser(user, savedWorkspace),
    });
  }));

  app.post('/api/billing/create-checkout-session', asyncRoute(async (req, res) => {
    const user = await requireUser(req, res);
    if (!user) {
      return;
    }

    try {
      const session = await createCheckoutSession(user);
      await logEvent('stripe.checkout.created', { userId: user.id });
      res.json({ url: session.url });
    } catch (error) {
      const message = getAuthConfig().stripeBillingEnabled ? 'Unable to start Stripe checkout.' : 'Stripe billing is not configured.';
      await logEvent('stripe.checkout.failed', { userId: user.id, reason: message }, 'warn');
      res.status(400).json({ error: message });
    }
  }));

  app.get('/api/billing/checkout-status', asyncRoute(async (req, res) => {
    const user = await requireUser(req, res);
    if (!user) {
      return;
    }

    const sessionId = typeof req.query.sessionId === 'string' ? req.query.sessionId : '';
    if (!sessionId) {
      return res.status(400).json({ error: 'A checkout session id is required.' });
    }

    try {
      const status = await readCheckoutSession(sessionId,user.id);
      res.json(status);
    } catch (error) {
      const message = 'Unable to read the checkout session.';
      res.status(400).json({ error: message });
    }
  }));

  app.post('/api/advisor-awards', asyncRoute(async (req, res) => {
    res.set('cache-control', 'no-store');
    if (Buffer.byteLength(JSON.stringify(req.body ?? {})) > 2_048)
      return res.status(413).json({ error: 'Request too large.' });
    const target = validAwardTarget(req.body);
    if (!target) return res.status(400).json({ error: 'A public advisor name and institution are required.' });
    res.json({ sources: await findAwardRecords(target, req.body?.refresh === true) });
  }));

  app.post('/api/discover-researchers', asyncRoute(async (req, res) => {
    const { studentProfile } = req.body ?? {};

    if (!isStudentProfile(studentProfile)) {
      return res.status(400).json({ error: 'A valid student profile is required before discovering researchers.' });
    }

    try {
      const user = await getCurrentUser(req);
      await logEvent('discovery.run.started', {
        userId: user?.id ?? null,
        studentProfileId: studentProfile.id,
        field: studentProfile.field,
      });
      const result = process.env.MENTORFIT_API_TEST_MODE === 'true'
        ? (await import('./server/services/api-test-fixtures')).buildApiTestDiscovery(studentProfile)
        : req.body.publications===true
          ? await (await import('./server/services/publication-search')).publicationSearch(studentProfile)
          : directoryDiscovery(studentProfile,req.body.expanded===true,user && user.plan!=='pro'?0:req.body.page);
      const { discoveryMeta }=result;
      const limited=user && user.plan!=='pro';
      const professors=limited ? result.professors.slice(0,10) : result.professors;
      const pool='leads' in result && Array.isArray(result.leads) ? result.leads : [];
      const leads=limited ? pool.slice(0,10-professors.length) : pool;
      discoveryMeta.resultCount=professors.length+leads.length;

      await logEvent('discovery.run.completed', {
        userId: user?.id ?? null,
        resultCount: professors.length+leads.length,
        candidateCount: discoveryMeta?.candidateCount ?? null,
        degradedSources: discoveryMeta?.sources.filter((source) => source.status !== 'success').map((source) => source.source) ?? [],
      });
      const degraded = discoveryMeta?.sources.some(source => source.status === 'degraded');
      res.json({ professors, leads, discoveryMeta, degraded, partial: 'partial' in result && result.partial });
    } catch (error) {
      const upstream = (error as { status?: number })?.status;
      const timedOut = error instanceof Error && ['AbortError', 'TimeoutError'].includes(error.name);
      const status = upstream === 429 ? 429 : timedOut ? 504 : 503;
      const message = status === 429 ? 'Source rate limit reached. Retry later.' : 'Discovery temporarily unavailable. Retry later.';
      await logEvent('discovery.run.failed', { reason: message }, 'error');
      res.status(status).json({ error: message });
    }
  }));

  app.post('/api/ingest-profile', asyncRoute(async (req, res) => {
    const { url, studentProfile } = req.body ?? {};

    if (typeof url !== 'string' || !url.trim()) {
      return res.status(400).json({ error: 'A public profile URL is required.' });
    }

    if (!isStudentProfile(studentProfile)) {
      return res.status(400).json({ error: 'A valid student profile is required before ingesting mentors.' });
    }

    try {
      const user = await getCurrentUser(req);
      const isPro = user?.plan === 'pro';

      if (!isPro && user) {
        const workspace = await getWorkspace(user.id);
        const manualProfessors = workspace.professors.filter((p) => p.profileOrigin === 'user');
        if (manualProfessors.length >= 3) {
          await logEvent('manual_ingest.failed', { userId: user.id, reason: 'plan_limit_reached' }, 'warn');
          return res.status(403).json({
            error: 'You have reached the limit of 3 manual professor ingestions on the Free plan.',
            code: 'PLAN_LIMIT_REACHED'
          });
        }
      }

      const fixture = process.env.MENTORFIT_API_TEST_MODE === 'true' ? {
        title: 'API Fixture Professor | Example University',
        description: 'Isolated page-level metadata for API verification.',
        headings: ['Research', 'Publications'],
        fetched: true,
        sourceType: 'Faculty Page' as const,
        sourceReliability: 0.78,
      } : undefined;
      const result = await manualPreview(url, studentProfile, fixture, req.body.selection, req.body.enrich===true);
      await logEvent('manual_ingest.completed', { status: result.status, requestId: res.getHeader('X-Request-Id') });
      res.status(result.status).json(result.body);
    } catch (error) {
      const message = 'Preview unavailable. Try again later.';
      await logEvent('manual_ingest.failed', { reason: message }, 'warn');
      res.status(503).json({ error: message });
    }
  }));

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  app.use((error: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (res.headersSent) {
      return next(error);
    }

    void logEvent('http.unhandled_error', {
      method: req.method,
      requestId: res.getHeader('X-Request-Id'),
      reason: 'Unknown request error.',
    }, 'error');
    return res.status(500).json({ error: 'The request could not be completed.' });
  });

  if (process.env.MENTORFIT_API_ONLY === 'true') {
    // API integration tests do not need Vite middleware or static assets.
  } else if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.status(404).sendFile(path.join(distPath, '404.html'));
    });
  }

  app.listen(PORT, process.env.MENTORFIT_API_TEST_MODE === 'true' ? '127.0.0.1' : process.env.BIND_HOST ?? '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
    if (process.env.PRECOMPUTE_ON_STARTUP !== 'false') {
      startPrecomputeScheduler();
    }
  });
}

startServer();
