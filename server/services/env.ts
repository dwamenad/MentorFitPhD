export type EnvVarCategory =
  | 'required_local'
  | 'required_production'
  | 'optional_enrichment'
  | 'feature_required'
  | 'nonblocking';

export type EnvVarReadiness = {
  name: string;
  category: EnvVarCategory;
  status: 'present' | 'missing' | 'invalid' | 'not_applicable';
  detail: string;
  blocking: boolean;
};

export type RuntimeEnvReport = {
  appEnv: string;
  nodeEnv: string;
  isProductionLike: boolean;
  publicAppUrl: string;
  allowedOrigins: string[];
  cookieSecure: boolean;
  cookieSameSite: 'Lax' | 'Strict' | 'None';
  variables: EnvVarReadiness[];
  launchBlockers: string[];
  warnings: string[];
};

function readEnv(name: string) {
  return process.env[name]?.trim() ?? '';
}

export function hasEnv(name: string) {
  return Boolean(readEnv(name));
}

function configured(names: string[]) {
  return names.some(hasEnv);
}

function isHttpsUrl(value: string) {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

function normalizeSameSite(value: string | undefined): RuntimeEnvReport['cookieSameSite'] {
  if (value === 'Strict' || value === 'None' || value === 'Lax') {
    return value;
  }

  return 'Lax';
}

function envItem(
  name: string,
  category: EnvVarCategory,
  status: EnvVarReadiness['status'],
  detail: string,
  blocking = false,
): EnvVarReadiness {
  return {
    name,
    category,
    status,
    detail,
    blocking,
  };
}

export function getPublicAppUrl() {
  return readEnv('PUBLIC_APP_URL') || readEnv('APP_URL') || 'http://localhost:3000';
}

export function getAppEnv() {
  return readEnv('APP_ENV') || readEnv('NODE_ENV') || 'development';
}

export function isProductionLikeEnv() {
  return getAppEnv() === 'production';
}

export function getCookieSecureSetting() {
  const explicit = readEnv('COOKIE_SECURE');
  if (explicit === 'true') {
    return true;
  }
  if (explicit === 'false') {
    return false;
  }

  return isProductionLikeEnv() || getPublicAppUrl().startsWith('https://');
}

export function getAllowedOrigins() {
  const origins = [
    getPublicAppUrl(),
    readEnv('APP_URL'),
    ...readEnv('CORS_ORIGINS').split(','),
  ]
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      try {
        const url = new URL(entry);
        return url.origin;
      } catch {
        return '';
      }
    })
    .filter(Boolean);

  return [...new Set(origins)];
}

export function buildRuntimeEnvReport(): RuntimeEnvReport {
  const appEnv = getAppEnv();
  const nodeEnv = readEnv('NODE_ENV') || 'development';
  const isProductionLike = appEnv === 'production';
  const publicAppUrl = getPublicAppUrl();
  const configuredPersistenceDriver = readEnv('PERSISTENCE_DRIVER');
  const persistenceDriver = configuredPersistenceDriver || (hasEnv('DATABASE_URL') && isProductionLike ? 'postgres' : 'file');
  const googleConfigured = configured(['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_CALLBACK_URL']);
  const googleRequired = readEnv('GOOGLE_OAUTH_REQUIRED') === 'true';
  const googleComplete = hasEnv('GOOGLE_CLIENT_ID') && hasEnv('GOOGLE_CLIENT_SECRET') && hasEnv('GOOGLE_CALLBACK_URL');
  const stripeConfigured = configured(['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'STRIPE_PRICE_ID']);
  const stripeRequired = readEnv('STRIPE_REQUIRED') === 'true';
  const stripeComplete = hasEnv('STRIPE_SECRET_KEY') && hasEnv('STRIPE_WEBHOOK_SECRET') && hasEnv('STRIPE_PRICE_ID');
  const cookieSecure = getCookieSecureSetting();
  const cookieSameSite = normalizeSameSite(readEnv('COOKIE_SAMESITE'));
  const variables: EnvVarReadiness[] = [];

  variables.push(envItem(
    'PERSISTENCE_DRIVER',
    'required_production',
    !configuredPersistenceDriver
      ? (isProductionLike ? 'missing' : 'not_applicable')
      : persistenceDriver === 'file' || persistenceDriver === 'postgres'
        ? 'present'
        : 'invalid',
    !configuredPersistenceDriver
      ? isProductionLike
        ? 'Set PERSISTENCE_DRIVER=postgres explicitly for production.'
        : `No explicit driver; local runtime will use ${persistenceDriver}.`
      : persistenceDriver === 'file' || persistenceDriver === 'postgres'
        ? `Using ${persistenceDriver}.`
        : 'Use "file" or "postgres".',
    isProductionLike,
  ));

  variables.push(envItem(
    'DATABASE_URL',
    'required_production',
    hasEnv('DATABASE_URL') ? 'present' : 'missing',
    hasEnv('DATABASE_URL')
      ? 'Configured for Postgres mode.'
      : 'Required when PERSISTENCE_DRIVER=postgres and for production launch.',
    isProductionLike || persistenceDriver === 'postgres',
  ));

  variables.push(envItem(
    'SESSION_SECRET',
    'required_production',
    hasEnv('SESSION_SECRET') && readEnv('SESSION_SECRET').length >= 32 ? 'present' : hasEnv('SESSION_SECRET') ? 'invalid' : 'missing',
    'Use a 32+ character secret for deployed session/CSRF hardening.',
    isProductionLike,
  ));

  variables.push(envItem(
    'PUBLIC_APP_URL',
    'required_production',
    hasEnv('PUBLIC_APP_URL') ? (isHttpsUrl(publicAppUrl) || !isProductionLike ? 'present' : 'invalid') : 'missing',
    'Canonical deployed browser URL used for redirects, CORS, and cookie checks.',
    isProductionLike,
  ));

  variables.push(envItem(
    'COOKIE_SECURE',
    'required_production',
    cookieSecure ? 'present' : 'invalid',
    cookieSecure ? 'Secure cookies are enabled.' : 'Secure cookies are disabled.',
    isProductionLike,
  ));

  variables.push(envItem(
    'API_BASE_URL',
    'nonblocking',
    hasEnv('API_BASE_URL') ? 'present' : 'not_applicable',
    'Not required for the current same-origin Vite/Express deployment.',
  ));

  variables.push(envItem(
    'GOOGLE_CLIENT_ID',
    'feature_required',
    hasEnv('GOOGLE_CLIENT_ID') ? 'present' : 'missing',
    googleComplete ? 'Google OAuth credentials are complete.' : 'Required only when Google OAuth is enabled or required.',
    googleRequired || (isProductionLike && googleConfigured && !googleComplete),
  ));
  variables.push(envItem(
    'GOOGLE_CLIENT_SECRET',
    'feature_required',
    hasEnv('GOOGLE_CLIENT_SECRET') ? 'present' : 'missing',
    'Required only when Google OAuth is enabled or required.',
    googleRequired || (isProductionLike && googleConfigured && !googleComplete),
  ));
  variables.push(envItem(
    'GOOGLE_CALLBACK_URL',
    'feature_required',
    hasEnv('GOOGLE_CALLBACK_URL') ? 'present' : 'missing',
    'Must match the deployed OAuth callback URL in Google Cloud.',
    googleRequired || (isProductionLike && googleConfigured && !googleComplete),
  ));

  variables.push(envItem(
    'STRIPE_SECRET_KEY',
    'feature_required',
    hasEnv('STRIPE_SECRET_KEY') ? 'present' : 'missing',
    'Required only when Stripe checkout is enabled or required.',
    stripeRequired || (isProductionLike && stripeConfigured && !stripeComplete),
  ));
  variables.push(envItem(
    'STRIPE_WEBHOOK_SECRET',
    'feature_required',
    hasEnv('STRIPE_WEBHOOK_SECRET') ? 'present' : 'missing',
    'Required for Stripe webhook signature verification.',
    stripeRequired || (isProductionLike && stripeConfigured && !stripeComplete),
  ));
  variables.push(envItem(
    'STRIPE_PRICE_ID',
    'feature_required',
    hasEnv('STRIPE_PRICE_ID') ? 'present' : 'missing',
    'Required only when Stripe checkout is enabled or required.',
    stripeRequired || (isProductionLike && stripeConfigured && !stripeComplete),
  ));

  variables.push(envItem(
    'OPENALEX_API_KEY',
    'optional_enrichment',
    hasEnv('OPENALEX_API_KEY') ? 'present' : 'missing',
    'Optional. OpenAlex currently uses public endpoints; OPENALEX_EMAIL is recommended for production etiquette.',
  ));
  variables.push(envItem(
    'OPENALEX_EMAIL',
    'optional_enrichment',
    hasEnv('OPENALEX_EMAIL') ? 'present' : 'missing',
    'Recommended for OpenAlex polite-pool usage.',
  ));
  variables.push(envItem(
    'SEMANTIC_SCHOLAR_API_KEY',
    'optional_enrichment',
    hasEnv('SEMANTIC_SCHOLAR_API_KEY') ? 'present' : 'missing',
    'Optional enrichment. Missing keys degrade Semantic Scholar source status without blocking discovery.',
  ));
  variables.push(envItem(
    'ORCID_SETTINGS',
    'nonblocking',
    'not_applicable',
    'ORCID public API is used without app-specific credentials.',
  ));

  const launchBlockers = variables
    .filter((entry) => entry.blocking && entry.status !== 'present')
    .map((entry) => `${entry.name}: ${entry.detail}`);

  if (isProductionLike && persistenceDriver !== 'postgres') {
    launchBlockers.push('PERSISTENCE_DRIVER must be postgres for production launch.');
  }
  if (isProductionLike && !isHttpsUrl(publicAppUrl)) {
    launchBlockers.push('PUBLIC_APP_URL must be HTTPS for production launch.');
  }

  const warnings = variables
    .filter((entry) => !entry.blocking && (entry.status === 'missing' || entry.status === 'invalid'))
    .map((entry) => `${entry.name}: ${entry.detail}`);

  if (!googleComplete) {
    warnings.push('Google OAuth is not fully configured; local development can continue.');
  }
  if (!stripeComplete) {
    warnings.push('Stripe checkout/webhooks are not fully configured; billing remains disabled.');
  }

  return {
    appEnv,
    nodeEnv,
    isProductionLike,
    publicAppUrl,
    allowedOrigins: getAllowedOrigins(),
    cookieSecure,
    cookieSameSite,
    variables,
    launchBlockers: [...new Set(launchBlockers)],
    warnings: [...new Set(warnings)],
  };
}

export function assertLaunchEnvironment() {
  const report = buildRuntimeEnvReport();
  if (report.isProductionLike && report.launchBlockers.length > 0) {
    throw new Error(`Production launch configuration is incomplete:\n- ${report.launchBlockers.join('\n- ')}`);
  }
}
