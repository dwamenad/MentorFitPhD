import { disableUsage, recordUsage } from '@/lib/usage';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import type { AuthConfig, AuthUser, DiscoveryMeta, MatchResult, Professor, StudentProfile, WorkspaceState } from '@/types';
import { clearStored, readStored, STORAGE_KEYS, writeStored } from '@/lib/persistence';
import { downloadProfessorReport } from '@/lib/report';
import { hasDiscoveryPool, mergeDiscoveredProfessors, recomputeMatches, sanitizePersistedProfessors } from '@/lib/recommendations';
import { getShortlistLimit, MAX_SHORTLIST_SIZE, MAX_COMPARISON_SIZE, buildWorkspaceState, createEmptyWorkspaceState, isWorkspaceEmpty, normalizeWorkspaceState } from '@/lib/workspace';
import { createCheckoutSession, discoverResearchers, fetchSession, login, logout, readCheckoutStatus, saveWorkspace, signup, type SessionResponse } from '@/lib/api';
import { normalizePreferredCountries } from '@/lib/countries';

const DEFAULT_AUTH_CONFIG: AuthConfig = {
  googleOAuthEnabled: false,
  stripeBillingEnabled: false,
  proPriceLabel: '',
  accountsEnabled: false,
};



function normalizeStudentProfile(profile: StudentProfile | null) {
  if (!profile) {
    return null;
  }

  return {
    ...profile,
    interestTags: profile.interestTags ?? [],
    preferencePreset: profile.preferencePreset ?? 'balanced',
    preferredCountries: normalizePreferredCountries((profile as Partial<StudentProfile>).preferredCountries),
  };
}

function normalizeIdSelection(ids: string[], professors: Professor[], limit: number, keepMostRecent = false) {
  const professorIds = new Set(professors.map((professor) => professor.id));
  const filtered = [...new Set(ids.filter((id) => professorIds.has(id)))];
  return keepMostRecent ? filtered.slice(-limit) : filtered.slice(0, limit);
}

export function useMentorFitApp() {
  const [initialState] = useState(() => {
    const storedStudentProfile = normalizeStudentProfile(readStored<StudentProfile | null>(STORAGE_KEYS.studentProfile, null));
    const storedProfessors = sanitizePersistedProfessors(readStored<Professor[]>(STORAGE_KEYS.professors, []));
    const storedDiscoveryMeta = readStored<DiscoveryMeta | null>(STORAGE_KEYS.discoveryMeta, null);
    const storedShortlistIds = readStored<string[]>(STORAGE_KEYS.shortlistIds, []);
    const storedComparisonIds = readStored<string[]>(STORAGE_KEYS.comparisonIds, []);
    const storedAuthUser = readStored<AuthUser | null>(STORAGE_KEYS.authUser, null);

    return {
      studentProfile: storedStudentProfile,
      professors: storedProfessors,
      discoveryMeta: storedDiscoveryMeta,
      shortlistIds: normalizeIdSelection(storedShortlistIds, storedProfessors, MAX_SHORTLIST_SIZE),
      comparisonIds: normalizeIdSelection(storedComparisonIds, storedProfessors, MAX_COMPARISON_SIZE, true),
      authUser: storedAuthUser,
    };
  });

  const [studentProfile, setStudentProfile] = useState<StudentProfile | null>(initialState.studentProfile);
  const [professors, setProfessors] = useState<Professor[]>(initialState.professors);
  const [matches, setMatches] = useState<MatchResult[]>(() => recomputeMatches(initialState.studentProfile, initialState.professors));
  const [discoveryMeta, setDiscoveryMeta] = useState<DiscoveryMeta | null>(initialState.discoveryMeta);
  const [shortlistIds, setShortlistIds] = useState<string[]>(initialState.shortlistIds);
  const [comparisonIds, setComparisonIds] = useState<string[]>(initialState.comparisonIds);
  const [authUser, setAuthUser] = useState<AuthUser | null>(initialState.authUser);
  useEffect(() => recordUsage('visit'), []);
  const [authConfig, setAuthConfig] = useState<AuthConfig>(DEFAULT_AUTH_CONFIG);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [isSyncingWorkspace, setIsSyncingWorkspace] = useState(false);
  const [discoveryState, setDiscoveryState] = useState<'idle' | 'ready' | 'empty' | 'partial' | 'error'>("idle");
  const [isDiscoveringRecommendations, setIsDiscoveringRecommendations] = useState(false);
  const [isStartingCheckout, setIsStartingCheckout] = useState(false);
  const [bootstrapProfile, setBootstrapProfile] = useState(hasDiscoveryPool(initialState.professors) ? null : initialState.studentProfile);
  const [hasHydratedSession, setHasHydratedSession] = useState(false);
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [pricingDialogOpen, setPricingDialogOpen] = useState(false);
  const [view, setView] = useState<'landing' | 'onboarding' | 'dashboard'>(() =>
    initialState.studentProfile ? 'dashboard' : 'landing',
  );

  const buildLocalWorkspace = () =>
    buildWorkspaceState({
      studentProfile,
      professors,
      discoveryMeta,
      shortlistIds,
      comparisonIds,
    });

  const search = useRef<AbortController | null>(null);
  useEffect(() => () => search.current?.abort(), []);

  const applyWorkspace = (workspace: WorkspaceState | null) => {
    search.current?.abort();
    setDiscoveryState("idle");
    const normalizedWorkspace = normalizeWorkspaceState(workspace);
    const nextStudentProfile = normalizeStudentProfile(normalizedWorkspace.studentProfile);
    const nextProfessors = sanitizePersistedProfessors(normalizedWorkspace.professors);
    const nextShortlistIds = normalizeIdSelection(normalizedWorkspace.shortlistIds, nextProfessors, MAX_SHORTLIST_SIZE);
    const nextComparisonIds = normalizeIdSelection(normalizedWorkspace.comparisonIds, nextProfessors, MAX_COMPARISON_SIZE, true);

    setStudentProfile(nextStudentProfile);
    setProfessors(nextProfessors);
    setMatches(recomputeMatches(nextStudentProfile, nextProfessors));
    setDiscoveryMeta(normalizedWorkspace.discoveryMeta ?? null);
    setShortlistIds(nextShortlistIds);
    setComparisonIds(nextComparisonIds);
    setIsDiscoveringRecommendations(false);
    setBootstrapProfile(hasDiscoveryPool(nextProfessors) ? null : nextStudentProfile);
    setView(nextStudentProfile ? 'dashboard' : 'landing');
  };

  const revision = useRef<string | null>(null);
  const staleTab = useRef(false);
  useEffect(() => {
    const keys = new Set<string>([STORAGE_KEYS.studentProfile, STORAGE_KEYS.professors,
      STORAGE_KEYS.shortlistIds, STORAGE_KEYS.comparisonIds]);
    const changed = (event: StorageEvent) => {
      if (event.storageArea !== localStorage || (event.key && !keys.has(event.key)) || staleTab.current) return;
      staleTab.current = true;
      revision.current = null;
      toast.warning('Another tab changed the workspace. Saving here is paused. Export any edits, then reload.', { duration: Infinity });
    };
    window.addEventListener('storage', changed);
    return () => window.removeEventListener('storage', changed);
  }, []);
  const pending = useRef(Promise.resolve());
  const currentWorkspace = useRef(buildLocalWorkspace);
  currentWorkspace.current = buildLocalWorkspace;

  const saveWorkspaceRemote = (workspace: WorkspaceState) => {
    const task = pending.current.then(async () => {
      if (!revision.current || staleTab.current) return;
      const payload = await saveWorkspace({ ...workspace, updatedAt: revision.current });
      revision.current = payload.workspace?.updatedAt ?? null;
      if (payload.user) setAuthUser(payload.user);
    });
    pending.current = task.catch(error => {
      revision.current = null;
      toast.error(error instanceof Error ? error.message : 'Sync paused. Your changes remain local.', { duration: Infinity });
    });
    return pending.current;
  };

  const hydrateSession = async (payload: SessionResponse, options?: { mergeLocalIfRemoteEmpty?: boolean }) => {
    setAuthConfig(payload.authConfig ?? DEFAULT_AUTH_CONFIG);

    if (!payload.user) {
      setAuthUser(null);
      return;
    }

    setAuthUser(payload.user);

    const remoteWorkspace = normalizeWorkspaceState(payload.workspace);
    const localWorkspace = currentWorkspace.current();
    revision.current = payload.workspace?.updatedAt ?? new Date(0).toISOString();
    const content = (w: WorkspaceState) => JSON.stringify([w.studentProfile, w.professors, w.shortlistIds, w.comparisonIds]);
    if (!isWorkspaceEmpty(localWorkspace) && !isWorkspaceEmpty(remoteWorkspace)
        && content(localWorkspace) !== content(remoteWorkspace)) {
      if (!window.confirm('This device and the account have different workspaces. Replace local data with the account version? Cancel keeps local changes and pauses sync.')) {
        revision.current = null;
        toast.warning('Sync paused. Export your local workspace before loading the account version.', { duration: Infinity });
        return;
      }
    }

    if ((options?.mergeLocalIfRemoteEmpty ?? true) && isWorkspaceEmpty(remoteWorkspace) && !isWorkspaceEmpty(localWorkspace)) {
      await saveWorkspaceRemote(localWorkspace);
      setView(localWorkspace.studentProfile ? 'dashboard' : 'landing');
      return;
    }

    if (!isWorkspaceEmpty(remoteWorkspace)) {
      applyWorkspace(remoteWorkspace);
    } else {
      setView(studentProfile ? 'dashboard' : 'landing');
    }
  };

  useEffect(() => {
    if (staleTab.current) return;
    if (studentProfile) {
      writeStored(STORAGE_KEYS.studentProfile, studentProfile);
    } else {
      clearStored([STORAGE_KEYS.studentProfile]);
    }
  }, [studentProfile]);

  useEffect(() => {
    if (staleTab.current) return;
    try {
      writeStored(STORAGE_KEYS.professors, professors);
    } catch {
      toast.error('Browser storage full. Export your data before leaving this page.', { duration: Infinity });
    }
  }, [professors]);

  useEffect(() => {
    if (staleTab.current) return;
    if (discoveryMeta) {
      writeStored(STORAGE_KEYS.discoveryMeta, discoveryMeta);
    } else {
      clearStored([STORAGE_KEYS.discoveryMeta]);
    }
  }, [discoveryMeta]);

  useEffect(() => {
    setMatches(recomputeMatches(studentProfile, professors));
  }, [studentProfile, professors]);

  useEffect(() => {
    if (staleTab.current) return;
    try { writeStored(STORAGE_KEYS.matches, matches); } catch {
      clearStored([STORAGE_KEYS.matches]); // Derived from the profile and records on load.
    }
  }, [matches]);

  useEffect(() => {
    if (staleTab.current) return;
    writeStored(STORAGE_KEYS.shortlistIds, shortlistIds);
  }, [shortlistIds]);

  useEffect(() => {
    if (staleTab.current) return;
    writeStored(STORAGE_KEYS.comparisonIds, comparisonIds);
  }, [comparisonIds]);

  useEffect(() => {
    if (authUser) {
      writeStored(STORAGE_KEYS.authUser, authUser);
    } else {
      clearStored([STORAGE_KEYS.authUser]);
    }
  }, [authUser]);

  useEffect(() => {
    setShortlistIds((current) => {
      const next = normalizeIdSelection(current, professors, MAX_SHORTLIST_SIZE);
      return JSON.stringify(next) === JSON.stringify(current) ? current : next;
    });

    setComparisonIds((current) => {
      const next = normalizeIdSelection(current, professors, MAX_COMPARISON_SIZE, true);
      return JSON.stringify(next) === JSON.stringify(current) ? current : next;
    });
  }, [professors, authUser]);

  useEffect(() => {
    if (!authUser) {
      return;
    }

    setAuthUser((current) => {
      if (!current) {
        return current;
      }

      if (current.shortlistCount === shortlistIds.length && current.comparisonCount === comparisonIds.length) {
        return current;
      }

      return {
        ...current,
        shortlistCount: shortlistIds.length,
        comparisonCount: comparisonIds.length,
      };
    });
  }, [authUser, shortlistIds.length, comparisonIds.length]);

  const protectedIds = useRef<string[]>([]);
  protectedIds.current = [...shortlistIds, ...comparisonIds];
  const applyDiscovery = (payload: Awaited<ReturnType<typeof discoverResearchers>>) => {
    const discovered = payload.professors ?? [];
    setProfessors((current) => mergeDiscoveredProfessors(current, discovered, protectedIds.current, payload.discoveryMeta?.generatedAt));
    setDiscoveryMeta(payload.discoveryMeta ?? null);
    const degraded = payload.discoveryMeta?.sources.some(source => source.source === 'openAlex' && source.status === 'degraded');
    setDiscoveryState(payload.partial || degraded ? 'partial' : discovered.length ? 'ready' : 'empty');
    return discovered.length;
  };

  const refreshRecommendations = async (profile: StudentProfile, expanded = false) => {
    search.current?.abort();
    const controller = new AbortController();
    search.current = controller;
    const started = performance.now();
    recordUsage('discoveryStarted');
    setIsDiscoveringRecommendations(true);
    try {
      const payload = await discoverResearchers(profile, controller.signal, expanded);
      if (controller.signal.aborted) return;
      applyDiscovery(payload);
      const sources = payload.discoveryMeta?.sources ?? [];
      const partial = payload.partial || sources.some(s => s.status === 'degraded');
      recordUsage(partial ? 'partial' : 'completed', performance.now() - started,
        sources.filter(s => s.status === 'success').length, sources.filter(s => s.status !== 'skipped').length);
    } catch (error) {
      if (controller.signal.aborted) return;
      recordUsage('failed', performance.now() - started);
      setDiscoveryState('error');
      if (!navigator.onLine) toast.error('Offline. Reconnect and try again.');
      else if (error instanceof Error && error.name === 'RateLimitError') toast.error(error.message);
    } finally {
      if (!controller.signal.aborted) setIsDiscoveringRecommendations(false);
    }
  };

  useEffect(() => {
    let cancelled = false;

    const loadSession = async () => {
      try {
        const payload = await fetchSession();
        if (cancelled) {
          return;
        }

        await hydrateSession(payload);
      } catch {
        if (!cancelled) {
          setAuthUser(null);
        }
      } finally {
        if (!cancelled) {
          setIsAuthLoading(false);
          setHasHydratedSession(true);
        }
      }
    };

    void loadSession();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!hasHydratedSession || !authUser) {
      return;
    }

    const workspace = buildLocalWorkspace();
    const timeout = window.setTimeout(async () => {
      setIsSyncingWorkspace(true);

      try {
        await saveWorkspaceRemote(workspace);
      } catch (error) {
        console.error(error);
      } finally {
        setIsSyncingWorkspace(false);
      }
    }, 700);

    return () => window.clearTimeout(timeout);
  }, [hasHydratedSession, authUser?.id, studentProfile, professors, discoveryMeta, shortlistIds, comparisonIds]);

  useEffect(() => {
    if (!bootstrapProfile) return;
    void refreshRecommendations(bootstrapProfile);
    const current = search.current;
    return () => current?.abort();
  }, [bootstrapProfile]);

  useEffect(() => {
    if (!hasHydratedSession || isAuthLoading) {
      return;
    }

    const url = new URL(window.location.href);
    const authStatus = url.searchParams.get('auth');
    const billingStatus = url.searchParams.get('billing');
    const sessionId = url.searchParams.get('session_id');

    if (!authStatus && !billingStatus && !sessionId) {
      return;
    }

    const consumeParams = async () => {
      if (authStatus === 'google-success') {
        toast.success('Signed in with Google.');
      } else if (authStatus === 'google-failed') {
        toast.error('Google sign-in could not be completed.');
      } else if (authStatus === 'google-unavailable') {
        toast.error('Google OAuth is not configured yet.');
      }

      if (billingStatus === 'cancel') {
        toast.message('Stripe checkout was canceled.');
      } else if (billingStatus === 'success' && sessionId && authUser) {
        try {
          const payload = await readCheckoutStatus(sessionId);
          const label = payload.subscriptionStatus ?? payload.status ?? 'completed';
          toast.success(`Stripe checkout ${label}.`);
        } catch {
          toast.success('Stripe checkout completed. Your plan will update shortly.');
        }
      }

      url.searchParams.delete('auth');
      url.searchParams.delete('billing');
      url.searchParams.delete('session_id');
      window.history.replaceState({}, '', url.toString());
    };

    void consumeParams();
  }, [hasHydratedSession, isAuthLoading, authUser]);

  const handleStart = () => {
    setView(studentProfile ? 'dashboard' : 'onboarding');
  };

  const handleOnboardingComplete = (profile: StudentProfile) => {
    const normalizedProfile = normalizeStudentProfile(profile);
    if (!normalizedProfile) {
      return;
    }

    recordUsage('onboardingCompleted');
    setStudentProfile(normalizedProfile);
    setView('dashboard');
    setBootstrapProfile(null);
    void refreshRecommendations(normalizedProfile);
  };

  const handleRefreshRecommendations = (expanded = false) => {
    if (!studentProfile) {
      return;
    }

    setBootstrapProfile(null);
    void refreshRecommendations(studentProfile, expanded);
  };

  const handleSignup = async (name: string, email: string, password: string) => {
    const payload = await signup(name, email, password);
    await hydrateSession(payload);
    toast.success('Account created.');
  };

  const handleLogin = async (email: string, password: string) => {
    const payload = await login(email, password);
    await hydrateSession(payload);
    toast.success('Signed in.');
  };

  const handleSignOut = async () => {
    try {
      await logout();
    } catch {
      toast.error('Sign-out could not be confirmed. Retry before leaving this device.');
      return;
    }
    revision.current = null;
    setAuthUser(null);
    clearStored([STORAGE_KEYS.authUser]);
    toast.success('Signed out. Your current workspace stays on this browser until you reset it.');
  };

  const handleStartCheckout = async () => {
    if (!authUser) {
      setPricingDialogOpen(false);
      setAuthDialogOpen(true);
      toast.message('Create an account before starting Stripe checkout.');
      return;
    }

    setIsStartingCheckout(true);
    try {
      const checkoutUrl = await createCheckoutSession();
      window.location.assign(checkoutUrl);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to start Stripe checkout.');
    } finally {
      setIsStartingCheckout(false);
    }
  };

  const handleResetWorkspace = () => {
    if (staleTab.current) return toast.error('Reload the latest workspace before clearing it.');
    const emptyWorkspace = createEmptyWorkspaceState();

    if (!disableUsage()) toast.error('Could not clear usage statistics. Check your browser site data.');
    applyWorkspace(emptyWorkspace);
    try {
      for (const key of Object.keys(sessionStorage)) {
        if (key.startsWith('mentorfit.profile-draft.')) sessionStorage.removeItem(key);
      }
    } catch {
      toast.error('Unable to remove drafts. Clear site data in your browser.');
    }
    clearStored([
      STORAGE_KEYS.studentProfile,
      STORAGE_KEYS.professors,
      STORAGE_KEYS.matches,
      STORAGE_KEYS.discoveryMeta,
      STORAGE_KEYS.shortlistIds,
      STORAGE_KEYS.comparisonIds,
    ]);
    setIsDiscoveringRecommendations(false);

    toast.success(authUser && !revision.current ? 'Local workspace cleared. Account sync is paused.' : 'Workspace cleared.');
  };

  const handleToggleComparison = (professorId: string) => {
    const limit = MAX_COMPARISON_SIZE;
    setComparisonIds((current) => {
      if (current.includes(professorId)) {
        return current.filter((id) => id !== professorId);
      }

      if (current.length >= limit) {
        toast.message(`Remove a selection before comparing more than ${limit} researchers.`);
        return current;
      }

      return [...new Set([...current, professorId])].slice(-limit);
    });
  };

  const handleToggleShortlist = (professorId: string) => {
    const limit = getShortlistLimit(authUser);
    if (shortlistIds.includes(professorId) && professors.find(p => p.id === professorId)?.application) {
      if (!window.confirm('Remove this advisor and delete their application notes, checklist and reading list?')) return;
      setProfessors(records => records.map(p => p.id === professorId ? { ...p, application: undefined } : p));
    }
    if (!shortlistIds.includes(professorId) && shortlistIds.length < limit) recordUsage('shortlistSaved');
    setShortlistIds((current) => {
      if (current.includes(professorId)) {
        toast.success('Removed from shortlist.');
        return current.filter((id) => id !== professorId);
      }

      if (current.length >= limit) {
        toast.error('Your saved list is full. Remove someone before adding another advisor.');
        return current;
      }

      toast.success('Added to shortlist.', { duration: 900 });
      return [...current, professorId];
    });
  };

  const handleDownloadReport = (professor: Professor, match: MatchResult) => {
    if (!studentProfile) {
      return;
    }

    downloadProfessorReport({
      professor,
      match,
      studentProfile,
      isShortlisted: shortlistIds.includes(professor.id),
    });
    toast.success('Report downloaded.');
  };

  return {
    view,
    studentProfile,
    professors,
    matches,
    discoveryMeta,
    shortlistIds,
    comparisonIds,
    authUser,
    authConfig,
    isAuthLoading,
    isSyncingWorkspace,
    discoveryState,
    isDiscoveringRecommendations,
    isStartingCheckout,
    authDialogOpen,
    pricingDialogOpen,
    setProfessors,
    setMatches,
    setShortlistIds,
    setComparisonIds,
    setAuthDialogOpen,
    setPricingDialogOpen,
    actions: {
      handleStart,
      handleOnboardingComplete,
      handleRefreshRecommendations,
      handleSignup,
      handleLogin,
      handleSignOut,
      handleStartCheckout,
      handleResetWorkspace,
      handleToggleComparison,
      handleToggleShortlist,
      handleDownloadReport,
      setView,
      refreshRecommendations,
    },
  };
}
