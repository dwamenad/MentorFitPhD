import { useEffect, useState } from 'react';
import { toast } from 'sonner';

import type { AuthConfig, AuthUser, DiscoveryMeta, MatchResult, Professor, StudentProfile, WorkspaceState } from '@/types';
import { clearStored, readStored, STORAGE_KEYS, writeStored } from '@/lib/persistence';
import { downloadProfessorReport } from '@/lib/report';
import { hasDiscoveryPool, mergeDiscoveredProfessors, recomputeMatches, sanitizePersistedProfessors } from '@/lib/recommendations';
import { buildWorkspaceState, createEmptyWorkspaceState, isWorkspaceEmpty, normalizeWorkspaceState } from '@/lib/workspace';
import { createCheckoutSession, discoverResearchers, fetchSession, login, logout, readCheckoutStatus, saveWorkspace, signup, type SessionResponse } from '@/lib/api';
import { normalizePreferredCountries } from '@/lib/countries';

const DEFAULT_AUTH_CONFIG: AuthConfig = {
  googleOAuthEnabled: false,
  stripeBillingEnabled: false,
  proPriceLabel: '$19 / month',
};

function getShortlistLimit(user: AuthUser | null): number {
  return user?.plan === 'pro' ? 40 : 5;
}

function getComparisonLimit(user: AuthUser | null): number {
  return user?.plan === 'pro' ? 4 : 2;
}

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
      shortlistIds: normalizeIdSelection(storedShortlistIds, storedProfessors, getShortlistLimit(storedAuthUser)),
      comparisonIds: normalizeIdSelection(storedComparisonIds, storedProfessors, getComparisonLimit(storedAuthUser), true),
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
  const [authConfig, setAuthConfig] = useState<AuthConfig>(DEFAULT_AUTH_CONFIG);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [isSyncingWorkspace, setIsSyncingWorkspace] = useState(false);
  const [discoveryState, setDiscoveryState] = useState<'idle' | 'ready' | 'empty' | 'partial' | 'error'>("idle");
  const [isDiscoveringRecommendations, setIsDiscoveringRecommendations] = useState(false);
  const [isStartingCheckout, setIsStartingCheckout] = useState(false);
  const [hasBootstrappedDiscovery, setHasBootstrappedDiscovery] = useState(() => hasDiscoveryPool(initialState.professors));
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

  const applyWorkspace = (workspace: WorkspaceState | null) => {
    const normalizedWorkspace = normalizeWorkspaceState(workspace);
    const nextStudentProfile = normalizeStudentProfile(normalizedWorkspace.studentProfile);
    const nextProfessors = sanitizePersistedProfessors(normalizedWorkspace.professors);
    const nextShortlistIds = normalizeIdSelection(normalizedWorkspace.shortlistIds, nextProfessors, getShortlistLimit(authUser));
    const nextComparisonIds = normalizeIdSelection(normalizedWorkspace.comparisonIds, nextProfessors, getComparisonLimit(authUser), true);

    setStudentProfile(nextStudentProfile);
    setProfessors(nextProfessors);
    setMatches(recomputeMatches(nextStudentProfile, nextProfessors));
    setDiscoveryMeta(normalizedWorkspace.discoveryMeta ?? null);
    setShortlistIds(nextShortlistIds);
    setComparisonIds(nextComparisonIds);
    setHasBootstrappedDiscovery(hasDiscoveryPool(nextProfessors));
    setView(nextStudentProfile ? 'dashboard' : 'landing');
  };

  const saveWorkspaceRemote = async (workspace: WorkspaceState) => {
    const payload = await saveWorkspace(workspace);
    if (payload.user) {
      setAuthUser(payload.user);
    }

    return payload.workspace ?? workspace;
  };

  const hydrateSession = async (payload: SessionResponse, options?: { mergeLocalIfRemoteEmpty?: boolean }) => {
    setAuthConfig(payload.authConfig ?? DEFAULT_AUTH_CONFIG);

    if (!payload.user) {
      setAuthUser(null);
      return;
    }

    setAuthUser(payload.user);

    const remoteWorkspace = normalizeWorkspaceState(payload.workspace);
    const localWorkspace = buildLocalWorkspace();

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
    if (studentProfile) {
      writeStored(STORAGE_KEYS.studentProfile, studentProfile);
    } else {
      clearStored([STORAGE_KEYS.studentProfile]);
    }
  }, [studentProfile]);

  useEffect(() => {
    writeStored(STORAGE_KEYS.professors, professors);
  }, [professors]);

  useEffect(() => {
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
    writeStored(STORAGE_KEYS.matches, matches);
  }, [matches]);

  useEffect(() => {
    writeStored(STORAGE_KEYS.shortlistIds, shortlistIds);
  }, [shortlistIds]);

  useEffect(() => {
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
      const next = normalizeIdSelection(current, professors, getShortlistLimit(authUser));
      return JSON.stringify(next) === JSON.stringify(current) ? current : next;
    });

    setComparisonIds((current) => {
      const next = normalizeIdSelection(current, professors, getComparisonLimit(authUser), true);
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

  const applyDiscovery = (payload: Awaited<ReturnType<typeof discoverResearchers>>) => {
    const discovered = payload.professors ?? [];
    setProfessors((current) => mergeDiscoveredProfessors(current, discovered));
    setDiscoveryMeta(payload.discoveryMeta ?? null);
    const degraded = payload.discoveryMeta?.sources.some(source => source.source === 'openAlex' && source.status === 'degraded');
    setDiscoveryState(payload.partial || degraded ? 'partial' : discovered.length ? 'ready' : 'empty');
    return discovered.length;
  };

  const refreshRecommendations = async (profile: StudentProfile, successMessage: string) => {
    const count = applyDiscovery(await discoverResearchers(profile));
    if (count) toast.success(successMessage);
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
    if (!studentProfile || hasDiscoveryPool(professors) || isDiscoveringRecommendations || hasBootstrappedDiscovery) {
      return;
    }

    let cancelled = false;
    setHasBootstrappedDiscovery(true);

    const bootstrapDiscovery = async () => {
      setIsDiscoveringRecommendations(true);

      try {
        const payload = await discoverResearchers(studentProfile);
        if (cancelled) return;
        const count = applyDiscovery(payload);
        if (count) toast.success(`Loaded ${count} researchers from academic sources.`);
      } catch {
        if (!cancelled) setDiscoveryState('error');
      } finally {
        if (!cancelled) {
          setIsDiscoveringRecommendations(false);
        }
      }
    };

    void bootstrapDiscovery();

    return () => {
      cancelled = true;
    };
  // Discovery updates loading and result state itself; those changes must not cancel the request.
  }, [studentProfile]);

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

    setStudentProfile(normalizedProfile);
    setView('dashboard');
    setIsDiscoveringRecommendations(true);
    setHasBootstrappedDiscovery(true);

    void (async () => {
      try {
        await refreshRecommendations(
          normalizedProfile,
          'Profile saved. Loaded researchers from academic sources.',
        );
      } catch {
        setDiscoveryState('error');
      } finally {
        setIsDiscoveringRecommendations(false);
      }
    })();
  };

  const handleRefreshRecommendations = () => {
    if (!studentProfile) {
      return;
    }

    setIsDiscoveringRecommendations(true);
    setHasBootstrappedDiscovery(true);

    void (async () => {
      try {
        await refreshRecommendations(
          studentProfile,
          'Refreshed researchers from academic sources.',
        );
      } catch {
        setDiscoveryState('error');
      } finally {
        setIsDiscoveringRecommendations(false);
      }
    })();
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
    } finally {
      setAuthUser(null);
      clearStored([STORAGE_KEYS.authUser]);
      toast.success('Signed out. Your current workspace stays on this browser until you reset it.');
    }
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
    const emptyWorkspace = createEmptyWorkspaceState();

    applyWorkspace(emptyWorkspace);
    clearStored([
      STORAGE_KEYS.studentProfile,
      STORAGE_KEYS.professors,
      STORAGE_KEYS.matches,
      STORAGE_KEYS.discoveryMeta,
      STORAGE_KEYS.shortlistIds,
      STORAGE_KEYS.comparisonIds,
    ]);
    setIsDiscoveringRecommendations(false);

    void (async () => {
      if (authUser) {
        try {
          await saveWorkspaceRemote(emptyWorkspace);
        } catch (error) {
          console.error(error);
        }
      }
    })();

    toast.success('Workspace cleared.');
  };

  const handleToggleComparison = (professorId: string) => {
    const limit = getComparisonLimit(authUser);
    setComparisonIds((current) => {
      if (current.includes(professorId)) {
        return current.filter((id) => id !== professorId);
      }

      if (current.length >= limit) {
        if (authUser?.plan !== 'pro') {
          toast.error('Free plan comparison is limited to 2 professors. Upgrade to Pro for more!', {
            action: {
              label: 'Upgrade',
              onClick: () => setPricingDialogOpen(true),
            },
          });
          return current;
        }
        toast.message('Comparison keeps only the 4 most recent selections.');
      }

      return [...new Set([...current, professorId])].slice(-limit);
    });
  };

  const handleToggleShortlist = (professorId: string) => {
    const limit = getShortlistLimit(authUser);
    setShortlistIds((current) => {
      if (current.includes(professorId)) {
        toast.success('Removed from shortlist.');
        return current.filter((id) => id !== professorId);
      }

      if (current.length >= limit) {
        if (authUser?.plan !== 'pro') {
          toast.error('Free plan is limited to 5 shortlisted profiles. Upgrade to Pro for more!', {
            action: {
              label: 'Upgrade',
              onClick: () => setPricingDialogOpen(true),
            },
          });
        } else {
          toast.error('Your shortlist is full. Remove someone before adding another professor.');
        }
        return current;
      }

      toast.success('Added to shortlist.');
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
