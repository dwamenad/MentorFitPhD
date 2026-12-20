import { toast } from 'sonner';
import type { AuthUser, DiscoveryMeta, MatchResult, Professor, StudentProfile, SuccessStory } from '../types';

export const STORAGE_KEYS = {
  studentProfile: 'mentorfit.student-profile',
  professors: 'mentorfit.professors',
  matches: 'mentorfit.matches',
  discoveryMeta: 'mentorfit.discovery-meta',
  shortlistIds: 'mentorfit.shortlist-ids',
  comparisonIds: 'mentorfit.comparison-ids',
  authUser: 'mentorfit.auth-user',
  stories: 'mentorfit.success-stories',
} as const;

function hasWindow() {
  return typeof window !== 'undefined';
}

export function readStored<T>(key: string, fallback: T): T {
  if (!hasWindow()) {
    return fallback;
  }

  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function writeStored<T>(key: string, value: T) {
  if (!hasWindow()) {
    return;
  }

  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    if (key === STORAGE_KEYS.matches || key === STORAGE_KEYS.professors) throw error;
    toast.error('Browser storage unavailable. Changes may be lost on reload.', { id: 'storage-error' });
  }
}

export function clearStored(keys: string[]) {
  if (!hasWindow()) {
    return;
  }

  try {
    keys.forEach((key) => window.localStorage.removeItem(key));
  } catch {
    toast.error('Unable to remove saved data. Clear site data in your browser.', { id: 'storage-error' });
  }
}

export type PersistedCoreState = {
  studentProfile: StudentProfile | null;
  professors: Professor[];
  matches: MatchResult[];
  discoveryMeta: DiscoveryMeta | null;
  shortlistIds: string[];
  comparisonIds: string[];
  authUser: AuthUser | null;
  stories: SuccessStory[];
};
