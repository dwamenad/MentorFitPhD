import { promises as fs } from 'node:fs';
import path from 'node:path';

type LogLevel = 'info' | 'warn' | 'error';

const LOG_FILE_PATH = path.join(process.cwd(), '.data', 'mentorfit', 'activity.log');
const REDACTED_KEYS = /password|secret|token|session|authorization|cookie|stripe-signature|email|userId|profileId|field|reason|url|query|notes?|name|contact|research|interests|bio|draft|address|^ip$/i;

function sanitize(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sanitize);
  }

  if (!value || typeof value !== 'object') {
    return value;
  }

  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([key, entry]) => [
      key,
      REDACTED_KEYS.test(key) ? '[redacted]' : sanitize(entry),
    ]),
  );
}

export async function logEvent(event: string, data: Record<string, unknown> = {}, level: LogLevel = 'info') {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    event,
    ...sanitize(data) as Record<string, unknown>,
  };

  const line = JSON.stringify(entry);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }

  if (process.env.VERCEL) return;

  try {
    await fs.mkdir(path.dirname(LOG_FILE_PATH), { recursive: true });
    await fs.appendFile(LOG_FILE_PATH, `${line}\n`, 'utf8');
  } catch (error) {
    console.error('Failed to write structured log entry:', error);
  }
}
