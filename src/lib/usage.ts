// One consent window per browser origin. No identifiers, event log or transport.
const key = 'mentorfit.usage.v1';
const lifetime = 30 * 86400000;
const inactivity = 30 * 60000;
const names = [
  'onboardingStarted', 'onboardingCompleted', 'discoveryStarted', 'completed', 'partial', 'failed',
  'resultInspected', 'useful', 'notUseful', 'shortlistSaved', 'compared', 'fundingOpened',
  'applicationCreated', 'submitted', 'recovered', 'returnVisit',
] as const;
type Action = typeof names[number];
type Usage = Record<Action, number> & {
  since: number; last: number; activationSeconds: number | null; usefulSeconds: number | null;
  latencyMs: number; successfulSources: number; attemptedSources: number; awaitingRecovery: boolean;
};
const count = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : 0;

export function disableUsage() {
  try { localStorage.removeItem(key); return true; } catch { return false; }
}

export function readUsage(): Usage | null {
  try {
    const raw = JSON.parse(localStorage.getItem(key) || 'null');
    if (!raw) return null;
    const now = Date.now();
    if (!count(raw.since) || now < raw.since || now - raw.since >= lifetime) {
      disableUsage();
      return null;
    }
    const data = Object.fromEntries(names.map(name => [name, count(raw[name])])) as Record<Action, number>;
    return { ...data, since: raw.since, last: count(raw.last),
      activationSeconds: raw.activationSeconds == null ? null : count(raw.activationSeconds),
      usefulSeconds: raw.usefulSeconds == null ? null : count(raw.usefulSeconds),
      latencyMs: count(raw.latencyMs), successfulSources: count(raw.successfulSources),
      attemptedSources: count(raw.attemptedSources), awaitingRecovery: raw.awaitingRecovery === true };
  } catch { return null; }
}

export function enableUsage() {
  try {
    const now = Date.now();
    localStorage.setItem(key, JSON.stringify({ since: now, last: now }));
    return true;
  } catch { return false; }
}

export function recordUsage(action: Exclude<Action,'returnVisit'|'recovered'> | 'visit',
  ms = 0, successful = 0, attempted = 0) {
  const data = readUsage();
  if (!data) return;
  const now = Date.now();
  if (now - data.last >= inactivity) data.returnVisit++;
  data.last = now;
  if (action !== 'visit') data[action]++;
  const elapsed = Math.round((now - data.since) / 1000);
  if (action === 'useful' || action === 'shortlistSaved') data.activationSeconds ??= elapsed;
  if (action === 'useful') data.usefulSeconds ??= elapsed;
  if (action === 'completed' || action === 'partial' || action === 'failed') {
    data.latencyMs += count(Math.round(ms));
    data.successfulSources += count(successful);
    data.attemptedSources += count(attempted);
    if (data.awaitingRecovery && action === 'completed') data.recovered++;
    data.awaitingRecovery = action !== 'completed';
  }
  try { localStorage.setItem(key, JSON.stringify(data)); } catch { /* Optional metrics never block work. */ }
}
