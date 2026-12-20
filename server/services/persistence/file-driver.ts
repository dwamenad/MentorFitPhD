import { randomBytes, randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';

import type { SubscriptionStatus, WorkspaceState } from '../../../src/types.js';
import { clone, createEmptyWorkspace, normalizeEmail, SESSION_TTL_MS } from './shared.js';
import type { ApiCacheRecord, PersistenceDriver, StoredSession, StoredUser } from './types.js';

type FileDatabase = {
  users: StoredUser[];
  sessions: StoredSession[];
};

const DATA_ROOT = process.env.MENTORFIT_DATA_ROOT?.trim()
  ? path.resolve(process.env.MENTORFIT_DATA_ROOT)
  : path.join(process.cwd(), '.data', 'mentorfit');
const STORE_PATH = path.join(DATA_ROOT, 'store.json');
const API_CACHE_ROOT = path.join(DATA_ROOT, 'api-cache');

let writeQueue = Promise.resolve();

function defaultDatabase(): FileDatabase {
  return {
    users: [],
    sessions: [],
  };
}

function pruneExpired(database: FileDatabase) {
  const now = Date.now();
  database.sessions = database.sessions.filter((session) => new Date(session.expiresAt).getTime() > now);
}

async function ensureStoreFile() {
  await fs.mkdir(DATA_ROOT, { recursive: true });

  try {
    await fs.access(STORE_PATH);
  } catch {
    await fs.writeFile(STORE_PATH, JSON.stringify(defaultDatabase(), null, 2), 'utf8');
  }
}

async function readDatabaseFile() {
  await ensureStoreFile();
  const raw = await fs.readFile(STORE_PATH, 'utf8');
  const parsed = JSON.parse(raw || '{}') as Partial<FileDatabase>;
  const database: FileDatabase = {
    users: Array.isArray(parsed.users) ? parsed.users : [],
    sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
  };
  pruneExpired(database);
  return database;
}

function buildApiCachePath(source: string, inputHash: string) {
  const safeSource = source.replace(/[^a-zA-Z0-9_-]/g, '_');
  return path.join(API_CACHE_ROOT, safeSource, `${inputHash}.json`);
}

async function writeDatabaseFile(database: FileDatabase) {
  const tempPath = `${STORE_PATH}.tmp`;
  await fs.writeFile(tempPath, JSON.stringify(database, null, 2), 'utf8');
  await fs.rename(tempPath, STORE_PATH);
}

async function withDatabase<T>(mutator: (database: FileDatabase) => Promise<T> | T): Promise<T> {
  const operation = writeQueue.then(async () => {
    const database = await readDatabaseFile();
    const result = await mutator(database);
    await writeDatabaseFile(database);
    return result;
  });

  writeQueue = operation.then(() => undefined, () => undefined);
  return operation;
}

async function readDatabase<T>(selector: (database: FileDatabase) => Promise<T> | T): Promise<T> {
  await writeQueue;
  const database = await readDatabaseFile();
  return selector(database);
}

export function createFilePersistenceDriver(): PersistenceDriver {
  return {
    name: 'file',
    initialize: ensureStoreFile,
    findUserByEmail: async (email) => {
      const normalizedEmail = normalizeEmail(email);
      return readDatabase((database) => clone(database.users.find((user) => user.email === normalizedEmail) ?? null));
    },
    findUserById: async (userId) => readDatabase((database) => clone(database.users.find((user) => user.id === userId) ?? null)),
    findUserByGoogleSubject: async (googleSubject) => readDatabase((database) => clone(database.users.find((user) => user.googleSubject === googleSubject) ?? null)),
    findUserByStripeCustomerId: async (stripeCustomerId) => readDatabase((database) => clone(database.users.find((user) => user.stripeCustomerId === stripeCustomerId) ?? null)),
    createPasswordUser: async ({ email, name, passwordHash }) => {
      const normalizedEmail = normalizeEmail(email);
      return withDatabase((database) => {
        if (database.users.some((user) => user.email === normalizedEmail)) {
          throw new Error('An account with that email already exists.');
        }

        const now = new Date().toISOString();
        const user: StoredUser = {
          id: randomUUID(),
          email: normalizedEmail,
          name: name.trim(),
          passwordHash,
          createdAt: now,
          updatedAt: now,
          plan: 'free',
          subscriptionStatus: 'inactive',
          workspace: createEmptyWorkspace(),
        };

        database.users.push(user);
        return clone(user);
      });
    },
    upsertGoogleUser: async ({ email, name, googleSubject }) => {
      const normalizedEmail = normalizeEmail(email);
      return withDatabase((database) => {
        const now = new Date().toISOString();
        const existingBySubject = database.users.find((user) => user.googleSubject === googleSubject);
        if (existingBySubject) {
          existingBySubject.email = normalizedEmail;
          existingBySubject.name = name.trim() || existingBySubject.name;
          existingBySubject.updatedAt = now;
          return clone(existingBySubject);
        }

        const existingByEmail = database.users.find((user) => user.email === normalizedEmail);
        if (existingByEmail) {
          existingByEmail.googleSubject = googleSubject;
          existingByEmail.name = name.trim() || existingByEmail.name;
          existingByEmail.updatedAt = now;
          return clone(existingByEmail);
        }

        const user: StoredUser = {
          id: randomUUID(),
          email: normalizedEmail,
          name: name.trim() || normalizedEmail.split('@')[0],
          googleSubject,
          createdAt: now,
          updatedAt: now,
          plan: 'free',
          subscriptionStatus: 'inactive',
          workspace: createEmptyWorkspace(),
        };

        database.users.push(user);
        return clone(user);
      });
    },
    updateUser: async (userId, mutator) => withDatabase((database) => {
      const user = database.users.find((entry) => entry.id === userId);
      if (!user) {
        return null;
      }

      mutator(user);
      user.updatedAt = new Date().toISOString();
      return clone(user);
    }),
    createSession: async (userId) => {
      const token = randomBytes(32).toString('hex');
      const createdAt = new Date();
      const expiresAt = new Date(createdAt.getTime() + SESSION_TTL_MS);

      await withDatabase((database) => {
        database.sessions.push({
          token,
          userId,
          createdAt: createdAt.toISOString(),
          expiresAt: expiresAt.toISOString(),
        });
      });

      return token;
    },
    deleteSession: async (token) => {
      await withDatabase((database) => {
        database.sessions = database.sessions.filter((session) => session.token !== token);
      });
    },
    findUserBySessionToken: async (token) => readDatabase((database) => {
      const session = database.sessions.find((entry) => entry.token === token);
      if (!session) {
        return null;
      }

      const user = database.users.find((entry) => entry.id === session.userId);
      return clone(user ?? null);
    }),
    getWorkspace: async (userId) => readDatabase((database) => {
      const user = database.users.find((entry) => entry.id === userId);
      return clone(user?.workspace ?? createEmptyWorkspace());
    }),
    saveWorkspace: async (userId, workspace, expected) => withDatabase((database) => {
      const user = database.users.find((entry) => entry.id === userId);
      if (!user) {
        return null;
      }

      if (expected !== undefined && user.workspace.updatedAt !== expected) throw new Error('WORKSPACE_CONFLICT');
      user.workspace = clone(workspace);
      user.updatedAt = new Date().toISOString();
      return clone(user.workspace);
    }),
    readApiCache: async <T>(source: string, inputHash: string) => {
      const filePath = buildApiCachePath(source, inputHash);

      try {
        const raw = await fs.readFile(filePath, 'utf8');
        const entry = JSON.parse(raw) as ApiCacheRecord<T>;
        if (new Date(entry.expiresAt).getTime() <= Date.now()) {
          await fs.unlink(filePath).catch(() => undefined);
          return null;
        }

        return clone(entry);
      } catch {
        return null;
      }
    },
    writeApiCache: async (record) => {
      const filePath = buildApiCachePath(record.source, record.inputHash);
      await fs.mkdir(path.dirname(filePath), { recursive: true });
      await fs.writeFile(filePath, JSON.stringify(record), 'utf8');
    },
  };
}

export type { SubscriptionStatus, WorkspaceState };
