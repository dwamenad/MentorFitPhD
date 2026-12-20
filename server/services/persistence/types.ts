import type { SubscriptionStatus, WorkspaceState } from '../../../src/types.js';

export type PersistenceDriverName = 'file' | 'postgres';

export type StoredUser = {
  id: string;
  email: string;
  name: string;
  passwordHash?: string;
  googleSubject?: string;
  createdAt: string;
  updatedAt: string;
  plan: 'free' | 'pro';
  subscriptionStatus: SubscriptionStatus;
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  workspace: WorkspaceState | null;
};

export type StoredSession = {
  token: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
};

export type ApiCacheRecord<T = unknown> = {
  source: string;
  inputHash: string;
  payload: T;
  createdAt: string;
  expiresAt: string;
  status: 'success' | 'error';
  error?: {
    message: string;
    code?: string;
  };
};

export type PersistenceDriver = {
  name: PersistenceDriverName;
  initialize: () => Promise<void>;
  findUserByEmail: (email: string) => Promise<StoredUser | null>;
  findUserById: (userId: string) => Promise<StoredUser | null>;
  findUserByGoogleSubject: (googleSubject: string) => Promise<StoredUser | null>;
  findUserByStripeCustomerId: (stripeCustomerId: string) => Promise<StoredUser | null>;
  createPasswordUser: (input: { email: string; name: string; passwordHash: string }) => Promise<StoredUser>;
  upsertGoogleUser: (input: { email: string; name: string; googleSubject: string }) => Promise<StoredUser>;
  updateUser: (userId: string, mutator: (user: StoredUser) => void) => Promise<StoredUser | null>;
  createSession: (userId: string) => Promise<string>;
  deleteSession: (token: string) => Promise<void>;
  findUserBySessionToken: (token: string) => Promise<StoredUser | null>;
  getWorkspace: (userId: string) => Promise<WorkspaceState>;
  saveWorkspace: (userId: string, workspace: WorkspaceState, expected?: string) => Promise<WorkspaceState | null>;
  readApiCache: <T>(source: string, inputHash: string) => Promise<ApiCacheRecord<T> | null>;
  writeApiCache: <T>(record: ApiCacheRecord<T>) => Promise<void>;
};
