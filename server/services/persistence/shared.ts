import type { WorkspaceState } from '../../../src/types.js';

export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function createEmptyWorkspace(): WorkspaceState {
  return {
    studentProfile: null,
    professors: [],
    matches: [],
    discoveryMeta: null,
    shortlistIds: [],
    comparisonIds: [],
    updatedAt: new Date(0).toISOString(),
  };
}
