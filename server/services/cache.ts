import { createHash } from 'node:crypto';
import { readApiCache, writeApiCache } from './store.js';

type CacheEntry<T> = {
  expiresAt: number;
  value: T;
};

type ReadThroughCacheOptions<T> = {
  namespace: string;
  key: string;
  ttlMs: number;
  loader: () => Promise<T>;
  shouldCache?: (value: T) => boolean;
};

const memoryCache = new Map<string, CacheEntry<unknown>>();
const inflightLoads = new Map<string, Promise<unknown>>();

export const cacheStats = {
  hits: 0,
  misses: 0,
};

export function clearCacheStats() {
  cacheStats.hits = 0;
  cacheStats.misses = 0;
}

function buildCompoundKey(namespace: string, key: string) {
  return `${namespace}:${key}`;
}

function buildInputHash(namespace: string, key: string) {
  return createHash('sha256').update(buildCompoundKey(namespace, key)).digest('hex');
}

async function readPersistentCache<T>(namespace: string, key: string) {
  try {
    const record = await readApiCache<T>(namespace, buildInputHash(namespace, key));
    if (!record || record.status !== 'success') {
      return null;
    }

    return {
      expiresAt: new Date(record.expiresAt).getTime(),
      value: record.payload,
    };
  } catch {
    return null;
  }
}

async function writePersistentCache<T>(namespace: string, key: string, entry: CacheEntry<T>) {
  await writeApiCache<T>({
    source: namespace,
    inputHash: buildInputHash(namespace, key),
    payload: entry.value,
    createdAt: new Date().toISOString(),
    expiresAt: new Date(entry.expiresAt).toISOString(),
    status: 'success',
  });
}

export async function readThroughCache<T>({
  namespace,
  key,
  ttlMs,
  loader,
  shouldCache = () => true,
}: ReadThroughCacheOptions<T>) {
  const compoundKey = buildCompoundKey(namespace, key);
  const now = Date.now();
  const memoryEntry = memoryCache.get(compoundKey) as CacheEntry<T> | undefined;

  if (memoryEntry && memoryEntry.expiresAt > now) {
    cacheStats.hits++;
    return memoryEntry.value;
  }

  const persistentEntry = process.env.VERCEL ? null : await readPersistentCache<T>(namespace, key);
  if (persistentEntry) {
    cacheStats.hits++;
    memoryCache.set(compoundKey, persistentEntry);
    return persistentEntry.value;
  }

  const inflight = inflightLoads.get(compoundKey) as Promise<T> | undefined;
  if (inflight) {
    cacheStats.hits++;
    return inflight;
  }

  cacheStats.misses++;

  const loadPromise = (async () => {
    const value = await loader();

    if (shouldCache(value)) {
      const entry: CacheEntry<T> = {
        expiresAt: now + ttlMs,
        value,
      };

      if (memoryCache.size >= 1000) {
        const oldest = memoryCache.keys().next().value;
        if (oldest !== undefined) memoryCache.delete(oldest);
      }
      memoryCache.set(compoundKey, entry);
      if (!process.env.VERCEL) await writePersistentCache(namespace, key, entry);
    }

    return value;
  })();

  inflightLoads.set(compoundKey, loadPromise);

  try {
    return await loadPromise;
  } finally {
    inflightLoads.delete(compoundKey);
  }
}
