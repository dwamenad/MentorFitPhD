import type { SubscriptionStatus, WorkspaceState } from '../../src/types.js';
import { createFilePersistenceDriver } from './persistence/file-driver.js';
import { createPostgresPersistenceDriver } from './persistence/postgres-driver.js';
import { createEmptyWorkspace } from './persistence/shared.js';
import type { ApiCacheRecord, PersistenceDriver, PersistenceDriverName, StoredUser } from './persistence/types.js';
import { isProductionLikeEnv } from './env.js';

let activeDriver: PersistenceDriver | null = null;

function normalizeDriverName(value: string | undefined): PersistenceDriverName {
  if (value === 'postgres') {
    return 'postgres';
  }

  if (value === 'file') {
    return 'file';
  }

  if (value?.trim()) {
    throw new Error(`Unsupported PERSISTENCE_DRIVER "${value}". Use "file" or "postgres".`);
  }

  return process.env.DATABASE_URL && isProductionLikeEnv() ? 'postgres' : 'file';
}

export function getPersistenceDriverName(): PersistenceDriverName {
  return normalizeDriverName(process.env.PERSISTENCE_DRIVER);
}

export function getPersistenceDriverLabel() {
  const driverName = getPersistenceDriverName();
  return driverName === 'postgres' ? 'Postgres persistence driver' : 'local JSON file persistence driver';
}

export function getPersistenceStartupIssue() {
  try {
    const driverName = getPersistenceDriverName();
    if (driverName === 'postgres' && !process.env.DATABASE_URL?.trim()) {
      return 'PERSISTENCE_DRIVER=postgres requires DATABASE_URL.';
    }
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : 'Invalid persistence driver configuration.';
  }
}

function createDriver() {
  const issue = getPersistenceStartupIssue();
  if (issue) {
    throw new Error(issue);
  }

  return getPersistenceDriverName() === 'postgres'
    ? createPostgresPersistenceDriver()
    : createFilePersistenceDriver();
}

export function getPersistenceDriver() {
  if (!activeDriver) {
    activeDriver = createDriver();
  }

  return activeDriver;
}

export async function initializePersistence() {
  await getPersistenceDriver().initialize();
}

export { createEmptyWorkspace };
export type { ApiCacheRecord, StoredUser, SubscriptionStatus, WorkspaceState };

export async function findUserByEmail(email: string) {
  return getPersistenceDriver().findUserByEmail(email);
}

export async function findUserById(userId: string) {
  return getPersistenceDriver().findUserById(userId);
}

export async function findUserByGoogleSubject(googleSubject: string) {
  return getPersistenceDriver().findUserByGoogleSubject(googleSubject);
}

export async function findUserByStripeCustomerId(stripeCustomerId: string) {
  return getPersistenceDriver().findUserByStripeCustomerId(stripeCustomerId);
}

export async function createPasswordUser(input: { email: string; name: string; passwordHash: string }) {
  return getPersistenceDriver().createPasswordUser(input);
}

export async function upsertGoogleUser(input: { email: string; name: string; googleSubject: string }) {
  return getPersistenceDriver().upsertGoogleUser(input);
}

export async function updateUser(userId: string, mutator: (user: StoredUser) => void) {
  return getPersistenceDriver().updateUser(userId, mutator);
}

export async function createSession(userId: string) {
  return getPersistenceDriver().createSession(userId);
}

export async function deleteSession(token: string) {
  return getPersistenceDriver().deleteSession(token);
}

export async function findUserBySessionToken(token: string) {
  return getPersistenceDriver().findUserBySessionToken(token);
}

export async function getWorkspace(userId: string) {
  return getPersistenceDriver().getWorkspace(userId);
}

export async function saveWorkspace(userId: string, workspace: WorkspaceState, expected?: string) {
  return getPersistenceDriver().saveWorkspace(userId, workspace, expected);
}

export async function readApiCache<T>(source: string, inputHash: string) {
  return getPersistenceDriver().readApiCache<T>(source, inputHash);
}

export async function writeApiCache<T>(record: ApiCacheRecord<T>) {
  return getPersistenceDriver().writeApiCache(record);
}

export async function updateUserBilling(userId: string, billing: {
  plan?: 'free' | 'pro';
  subscriptionStatus?: SubscriptionStatus;
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
}) {
  return updateUser(userId, (user) => {
    if (billing.plan) {
      user.plan = billing.plan;
    }
    if (billing.subscriptionStatus) {
      user.subscriptionStatus = billing.subscriptionStatus;
    }
    if (billing.stripeCustomerId) {
      user.stripeCustomerId = billing.stripeCustomerId;
    }
    if (billing.stripeSubscriptionId) {
      user.stripeSubscriptionId = billing.stripeSubscriptionId;
    }
  });
}

export async function attachStripeCustomerToUser(userId: string, stripeCustomerId: string) {
  return updateUser(userId, (user) => {
    user.stripeCustomerId = stripeCustomerId;
  });
}

export async function updateUserByStripeCustomerId(
  stripeCustomerId: string,
  mutator: (user: StoredUser) => void,
) {
  const user = await findUserByStripeCustomerId(stripeCustomerId);
  if (!user) {
    return null;
  }

  return updateUser(user.id, mutator);
}
