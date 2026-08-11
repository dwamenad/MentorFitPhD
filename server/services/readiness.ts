import type { ReadinessCategory, ReadinessItem, ReadinessReport } from '../../src/types';
import { getAppUrl, getAuthConfig, getSessionCookieConfig } from './auth';
import { buildRuntimeEnvReport, hasEnv } from './env';
import { validateGoogleCallbackUrl } from './google-oauth';
import { getPersistenceDriverName, getPersistenceStartupIssue } from './store';
import { checkPostgresStatus } from '../db/verification';

function item(
  id: string,
  label: string,
  status: ReadinessItem['status'],
  detail: string,
  action?: string,
): ReadinessItem {
  return {
    id,
    label,
    status,
    detail,
    action,
  };
}

function summarize(categories: ReadinessCategory[]) {
  const allItems = categories.flatMap((category) => category.items);

  return {
    ready: allItems.filter((entry) => entry.status === 'ready').length,
    attention: allItems.filter((entry) => entry.status === 'attention').length,
    todo: allItems.filter((entry) => entry.status === 'todo').length,
  };
}

async function readDatabaseStatus(persistenceDriver: string) {
  if (persistenceDriver !== 'postgres') {
    return {
      connected: false,
      migrationStatus: 'not_applicable',
      detail: 'File persistence mode does not require database connectivity.',
      missingTables: [] as string[],
    };
  }

  if (!hasEnv('DATABASE_URL')) {
    return {
      connected: false,
      migrationStatus: 'missing_database_url',
      detail: 'DATABASE_URL is required for Postgres readiness checks.',
      missingTables: [] as string[],
    };
  }

  try {
    const status = await checkPostgresStatus();
    return {
      connected: true,
      migrationStatus: status.ok ? 'ready' : 'missing_tables',
      detail: status.ok
        ? `${status.existingTables}/${status.requiredTables} required tables detected.`
        : `Missing tables: ${status.missingTables.join(', ')}`,
      missingTables: status.missingTables,
    };
  } catch (error) {
    return {
      connected: false,
      migrationStatus: 'connection_failed',
      detail: error instanceof Error ? error.message : 'Database connectivity check failed.',
      missingTables: [] as string[],
    };
  }
}

export async function buildReadinessReport(): Promise<ReadinessReport> {
  const authConfig = getAuthConfig();
  const envReport = buildRuntimeEnvReport();
  const isProduction = envReport.isProductionLike;
  const appUrl = getAppUrl();
  const persistenceDriver = getPersistenceDriverName();
  const persistenceIssue = getPersistenceStartupIssue();
  const database = await readDatabaseStatus(persistenceDriver);
  const cookieConfig = getSessionCookieConfig();
  const googleOAuthComplete = hasEnv('GOOGLE_CLIENT_ID') && hasEnv('GOOGLE_CLIENT_SECRET') && hasEnv('GOOGLE_CALLBACK_URL');
  const googleCallbackValid = validateGoogleCallbackUrl();
  const stripeCoreConfigured = hasEnv('STRIPE_SECRET_KEY') && hasEnv('STRIPE_PRICE_ID');
  const stripeComplete = stripeCoreConfigured && hasEnv('STRIPE_WEBHOOK_SECRET');

  const categories: ReadinessCategory[] = [
    {
      id: 'core-product',
      label: 'Core Product',
      items: [
        item(
          'onboarding-results-compare',
          'Onboarding, ranked results, shortlist, and compare flow',
          'ready',
          'Complete: the primary workflow remains implemented with deterministic ranking.',
        ),
        item(
          'manual-professor-evaluation',
          'Manual professor URL evaluation',
          'ready',
          'Complete: public URLs can be previewed, scored, and merged into the same ranking pool.',
        ),
        item(
          'ranking-evaluation-suite',
          'Ranking quality evaluation suite',
          'ready',
          'Complete: deterministic fixture tests cover ranking separation, weight sensitivity, stale profiles, manual URL confidence, duplicate handling, advising evidence limits, score-audit math, and display bands.',
        ),
      ],
    },
    {
      id: 'production-env',
      label: 'Production Environment',
      items: [
        item(
          'launch-blockers',
          'Launch-blocking env validation',
          envReport.launchBlockers.length > 0 ? 'todo' : 'ready',
          envReport.launchBlockers.length > 0
            ? `Missing or invalid launch blockers: ${envReport.launchBlockers.join(' | ')}`
            : 'Complete: no launch-blocking environment issues detected for the current APP_ENV/NODE_ENV mode.',
          envReport.launchBlockers.length > 0 ? 'Fix blockers before APP_ENV=production launch.' : undefined,
        ),
        item(
          'public-app-url',
          'Public app URL and CORS origin',
          envReport.allowedOrigins.length > 0 ? 'ready' : 'attention',
          `Environment-dependent: allowed origins are ${envReport.allowedOrigins.join(', ') || 'not configured'}.`,
          envReport.allowedOrigins.length > 0 ? undefined : 'Set PUBLIC_APP_URL for hosted deployments.',
        ),
        item(
          'payload-limits',
          'Payload limits',
          'ready',
          'Complete: JSON payloads are capped at 1 MB and malformed or oversized bodies fail with safe JSON errors.',
        ),
        item(
          'rate-limits',
          'Rate limiting',
          'ready',
          'Complete: auth, discovery, manual ingest, workspace, webhook, and default API routes have in-memory bounded request limits.',
        ),
      ],
    },
    {
      id: 'accounts-sync',
      label: 'Accounts, Sessions & Persistence',
      items: [
        item(
          'persistence-driver',
          'Persistence driver selection',
          persistenceIssue ? 'todo' : 'ready',
          persistenceIssue ?? `Complete: using ${persistenceDriver} persistence. Local development defaults to file mode when DATABASE_URL is missing.`,
          persistenceIssue ?? undefined,
        ),
        item(
          'database-connectivity',
          'Database connectivity',
          persistenceDriver === 'postgres' ? (database.connected ? 'ready' : 'todo') : 'attention',
          persistenceDriver === 'postgres'
            ? `Environment-dependent: ${database.detail}`
            : 'Environment-dependent: file mode is active, so live Postgres connectivity is not being checked.',
          persistenceDriver === 'postgres' && !database.connected ? 'Run npm run db:check with DATABASE_URL.' : undefined,
        ),
        item(
          'migration-status',
          'Real Postgres migration tested',
          persistenceDriver === 'postgres' && database.migrationStatus === 'ready' ? 'ready' : 'attention',
          persistenceDriver === 'postgres'
            ? `Environment-dependent: ${database.detail}`
            : 'Environment-dependent: migration status is only detectable with PERSISTENCE_DRIVER=postgres and DATABASE_URL.',
          'Run npm run db:migrate && npm run db:check && npm run smoke:postgres against the target database.',
        ),
        item(
          'session-cookie-safety',
          'Session cookie production safety',
          !isProduction || (cookieConfig.httpOnly && cookieConfig.secure) ? 'ready' : 'todo',
          `Complete/Environment-dependent: HttpOnly=${cookieConfig.httpOnly}; Secure=${cookieConfig.secure}; SameSite=${cookieConfig.sameSite}; expires after ${Math.round(cookieConfig.ttlSeconds / 86400)} days.`,
          !cookieConfig.secure && isProduction ? 'Set COOKIE_SECURE=true and use HTTPS PUBLIC_APP_URL.' : undefined,
        ),
        item(
          'workspace-ownership-checks',
          'Workspace ownership checks',
          'ready',
          'Complete: workspace reads and writes resolve from the HttpOnly session user id; clients cannot submit another owner id.',
        ),
        item(
          'csrf-origin-checks',
          'CSRF/origin checks',
          'ready',
          'Complete: SameSite cookies are paired with production origin checks on state-changing API routes.',
        ),
      ],
    },
    {
      id: 'oauth-billing',
      label: 'OAuth & Billing',
      items: [
        item(
          'oauth-callback-configuration',
          'OAuth callback configuration',
          googleOAuthComplete && googleCallbackValid ? 'ready' : 'attention',
          googleOAuthComplete && googleCallbackValid
            ? 'Complete: Google OAuth client id, secret, and callback URL are present and callback path is valid.'
            : 'Environment-dependent: Google OAuth is optional locally. Configure all Google values if Google sign-in is enabled or required.',
          googleOAuthComplete && googleCallbackValid ? undefined : 'Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_CALLBACK_URL ending in /auth/google/callback.',
        ),
        item(
          'google-oauth-safe-failure',
          'Google OAuth safe failure route',
          'ready',
          'Complete: missing credentials and callback errors redirect to safe user-facing auth failure states without crashing local development.',
        ),
        item(
          'stripe-checkout',
          'Stripe checkout readiness',
          stripeCoreConfigured ? 'ready' : 'attention',
          stripeCoreConfigured
            ? 'Environment-dependent: Stripe checkout has secret and price id configured.'
            : 'Missing but non-blocking locally: checkout route fails safely until STRIPE_SECRET_KEY and STRIPE_PRICE_ID are set.',
          stripeCoreConfigured ? undefined : 'Set STRIPE_SECRET_KEY and STRIPE_PRICE_ID to enable checkout.',
        ),
        item(
          'stripe-webhooks',
          'Stripe webhook readiness',
          stripeComplete ? 'ready' : 'attention',
          stripeComplete
            ? 'Complete/Environment-dependent: webhook signature verification is configured and duplicate event IDs are idempotently ignored in-process.'
            : 'Missing but non-blocking locally: webhook route verifies signatures only when STRIPE_WEBHOOK_SECRET is set.',
          stripeComplete ? undefined : 'Set STRIPE_WEBHOOK_SECRET and test invalid/valid signed events.',
        ),
      ],
    },
    {
      id: 'data-discovery',
      label: 'Academic API Degradation',
      items: [
        item(
          'openalex',
          'OpenAlex discovery backbone',
          'ready',
          hasEnv('OPENALEX_EMAIL')
            ? 'Complete: OpenAlex is enabled with a contact email for polite-pool usage.'
            : 'Partial: OpenAlex is enabled; OPENALEX_EMAIL is recommended before production traffic.',
          hasEnv('OPENALEX_EMAIL') ? undefined : 'Set OPENALEX_EMAIL in production.',
        ),
        item(
          'semantic-scholar',
          'Semantic Scholar enrichment',
          hasEnv('SEMANTIC_SCHOLAR_API_KEY') ? 'ready' : 'attention',
          hasEnv('SEMANTIC_SCHOLAR_API_KEY')
            ? 'Complete: Semantic Scholar API enrichment is enabled.'
            : 'Missing but non-blocking: Semantic Scholar source status becomes skipped/degraded until an API key is configured.',
          hasEnv('SEMANTIC_SCHOLAR_API_KEY') ? undefined : 'Add SEMANTIC_SCHOLAR_API_KEY after approval.',
        ),
        item(
          'orcid',
          'ORCID public enrichment',
          'ready',
          'Complete: ORCID public API failures degrade per profile and do not block OpenAlex-backed discovery results.',
        ),
        item(
          'faculty-page-degradation',
          'Faculty/lab page parse failure handling',
          'ready',
          'Complete: faculty/lab page fetch failures return sparse previews with lower source confidence instead of failing the run.',
        ),
        item(
          'external-api-policy',
          'External API timeout, retry, and cache fallback',
          'ready',
          `Complete: external requests use bounded timeouts/retries, source-specific failure logs, and persistence-backed cache through ${persistenceDriver}.`,
        ),
      ],
    },
    {
      id: 'operations',
      label: 'Operations & Verification',
      items: [
        item(
          'structured-logging',
          'Production logging',
          'ready',
          'Complete: structured JSONL logs cover HTTP requests, discovery lifecycle, external failures, manual ingest failures, auth events, workspace load/save, Stripe webhook processing, and readiness failures without logging secrets.',
        ),
        item(
          'api-cache',
          'API cache driver/status',
          'ready',
          `Complete: API cache records are persisted through the active ${persistenceDriver} driver with source, input hash, status, payload, and expiration metadata.`,
        ),
        item(
          'e2e-tests',
          'Browser E2E tests',
          'ready',
          'Complete: Playwright covers onboarding, ranked cards, score audit expansion, manual evaluation, shortlist, comparison, report download, and refresh persistence using mocked external APIs.',
        ),
        item(
          'production-smoke-tests',
          'Production smoke tests',
          hasEnv('DATABASE_URL') ? 'attention' : 'todo',
          hasEnv('DATABASE_URL')
            ? 'Environment-dependent: DATABASE_URL is available; run npm run smoke:postgres to verify live DB writes.'
            : 'Missing: live Postgres smoke tests require DATABASE_URL in this environment.',
          'Run npm run verify:postgres against the hosted Postgres database before claiming production readiness.',
        ),
        item(
          'hosted-deployment-checklist',
          'Hosted deployment checklist',
          'ready',
          'Complete: README documents file mode, local/prod Postgres, OAuth callbacks, Stripe webhooks, academic API keys, cookies, CORS, smoke commands, rollback notes, and known limitations.',
        ),
      ],
    },
  ];

  return {
    generatedAt: new Date().toISOString(),
    app: {
      version: process.env.npm_package_version || '0.0.0',
      buildTimestamp: process.env.BUILD_TIMESTAMP || process.env.VITE_BUILD_TIMESTAMP || null,
    },
    environment: {
      appEnv: envReport.appEnv,
      nodeEnv: envReport.nodeEnv,
      appUrl,
      publicAppUrl: envReport.publicAppUrl,
      port: process.env.PORT || '3000',
      dataStore: persistenceDriver === 'postgres' ? 'Postgres persistence driver' : 'local JSON file persistence driver',
      persistenceDriver,
    },
    diagnostics: {
      database,
      session: {
        httpOnly: cookieConfig.httpOnly,
        secure: cookieConfig.secure,
        sameSite: cookieConfig.sameSite,
        ttlSeconds: cookieConfig.ttlSeconds,
      },
      cache: {
        driver: persistenceDriver,
        status: 'configured',
      },
      externalApis: {
        openAlex: hasEnv('OPENALEX_EMAIL') || hasEnv('OPENALEX_API_KEY') ? 'configured' : 'public_without_contact_email',
        orcid: 'public_api',
        semanticScholar: hasEnv('SEMANTIC_SCHOLAR_API_KEY') ? 'configured' : 'skipped_without_key',
        facultyPages: 'best_effort_with_timeout_retry',
      },
    },
    launchBlockers: envReport.launchBlockers,
    warnings: envReport.warnings,
    summary: summarize(categories),
    categories,
  };
}
