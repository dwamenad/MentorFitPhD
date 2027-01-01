import type { Supervisor } from '@/lib/faculty-index';
import { guestProfile } from '@/components/QuickAdvisorSearch';
import type { AdvisorAction } from '@/components/FacultyDirectory';
import { disableUsage, recordUsage } from '@/lib/usage';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import type { AuthConfig, AuthUser, DiscoveryMeta, MatchResult, Professor, StudentProfile, WorkspaceState } from '@/types';
import { clearStored, readStored, STORAGE_KEYS, writeStored } from '@/lib/persistence';
import { downloadProfessorReport } from '@/lib/report';
import { mergeProfessorPool, hasDiscoveryPool, mergeDiscoveredProfessors, recomputeMatches, sanitizePersistedProfessors } from '@/lib/recommendations';
import { getShortlistLimit, MAX_SHORTLIST_SIZE, MAX_COMPARISON_SIZE, buildWorkspaceState, createEmptyWorkspaceState, isWorkspaceEmpty, normalizeWorkspaceState } from '@/lib/workspace';
import { ingestProfessorUrl, createCheckoutSession, discoverResearchers, fetchSession, login, logout, readCheckoutStatus, saveWorkspace, signup, type SessionResponse } from '@/lib/api';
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
    interestTags: [...new Map((profile.interestTags ?? []).map(t=>t.trim().replace(/\s+/g,' ')).filter(Boolean).map(t=>[t.toLowerCase(),t])).values()],
    preferencePreset: profile.preferencePreset ?? 'balanced',
    preferredCountries: normalizePreferredCountries((profile as Partial<StudentProfile>).preferredCountries),
  };
}

function normalizeIdSelection(ids: string[], professors: Professor[], limit: number, keepMostRecent = false) {
  const professorIds = new Set(professors.map((professor) => professor.id));
  const filtered = [...new Set(ids.filter((id) => professorIds.has(id)))];
  return keepMostRecent ? filtered.slice(-limit) : filtered.slice(0, limit);
}

const sessionChange = 'mentorfit.session-change';
const recoveryKey = (id: string) => 'mentorfit.pending.' + id;
const content = (w: WorkspaceState) => JSON.stringify([
  w.studentProfile, w.professors, w.shortlistIds, w.comparisonIds, w.discoveryMeta,
]);

// Keep pre-isolation data in place when the old client recorded an owner.
// New anonymous sessions then use a separate namespace, even after logout.
const legacyOwner = readStored<AuthUser | null>(STORAGE_KEYS.authUser, null)?.id;
const guestKey = (key: string) => legacyOwner ? 'mentorfit.guest.' + key : key;

function guestWorkspace(legacy = false) {
  const key = legacy ? (value: string) => value : guestKey;
  return normalizeWorkspaceState({
    ...createEmptyWorkspaceState(),
    studentProfile: normalizeStudentProfile(readStored<StudentProfile | null>(key(STORAGE_KEYS.studentProfile), null)),
    professors: readStored<Professor[]>(key(STORAGE_KEYS.professors), []),
    discoveryMeta: readStored<DiscoveryMeta | null>(key(STORAGE_KEYS.discoveryMeta), null),
    shortlistIds: readStored<string[]>(key(STORAGE_KEYS.shortlistIds), []),
    comparisonIds: readStored<string[]>(key(STORAGE_KEYS.comparisonIds), []),
  });
}

export function useMentorFitApp() {
  // Never render or discover against browser records before resolving the session.
  const [initialState] = useState(createEmptyWorkspaceState);
  const [studentProfile, setStudentProfile] = useState<StudentProfile | null>(initialState.studentProfile);
  const [professors, setProfessors] = useState<Professor[]>(initialState.professors);
  const [matches, setMatches] = useState<MatchResult[]>(() => recomputeMatches(initialState.studentProfile, initialState.professors));
  const [discoveryMeta, setDiscoveryMeta] = useState<DiscoveryMeta | null>(initialState.discoveryMeta);
  const [shortlistIds, setShortlistIds] = useState<string[]>(initialState.shortlistIds);
  const [comparisonIds, setComparisonIds] = useState<string[]>(initialState.comparisonIds);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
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
  const [view, setView] = useState<'landing' | 'onboarding' | 'dashboard'>('landing');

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

  const applyWorkspace = (workspace: WorkspaceState | null, resume = false) => {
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
    // Restoring saved data on load must not navigate away from the homepage.
    setView(resume && nextStudentProfile ? 'dashboard' : 'landing');
  };

  const revision = useRef<string | null>(null);
  const staleTab = useRef(false);
  const session = useRef(new AbortController());
  const pending = useRef(Promise.resolve());
  const saved = useRef('');
  const currentWorkspace = useRef(buildLocalWorkspace);
  currentWorkspace.current = buildLocalWorkspace;

  function invalidateSession() {
    session.current.abort();
    search.current?.abort();
    revision.current = null;
    pending.current = Promise.resolve();
  }

  useEffect(() => {
    const keys = new Set<string>([guestKey(STORAGE_KEYS.studentProfile), guestKey(STORAGE_KEYS.professors),
      guestKey(STORAGE_KEYS.shortlistIds), guestKey(STORAGE_KEYS.comparisonIds)]);
    const changed = (event: StorageEvent) => {
      if (event.storageArea !== localStorage) return;
      if (event.key === sessionChange || event.key === null) {
        invalidateSession();
        setIsAuthLoading(true);
        window.location.reload();
        return;
      }
      if (authUser || !keys.has(event.key) || staleTab.current) return;
      staleTab.current = true;
      toast.warning('Another tab changed the workspace. Saving here is paused. Export any edits, then reload.', { duration: Infinity });
    };
    window.addEventListener('storage', changed);
    return () => window.removeEventListener('storage', changed);
  }, [authUser?.id]);

  function saveWorkspaceRemote(workspace: WorkspaceState, owner: string, signal: AbortSignal) {
    const snapshot = content(workspace);
    pending.current = pending.current.then(async () => {
      if (signal.aborted || !revision.current || snapshot === saved.current) return;
      setIsSyncingWorkspace(true);
      try {
        const payload = await saveWorkspace({ ...workspace, updatedAt: revision.current }, owner, signal);
        if (signal.aborted) return;
        if (!payload.workspace?.updatedAt || (payload.user && payload.user.id !== owner)) {
          throw new Error('Account changed. Reload before continuing.');
        }
        saved.current = snapshot;
        revision.current = payload.workspace.updatedAt;
        if (payload.user) setAuthUser(payload.user);
        try {
          const key = recoveryKey(owner);
          if (sessionStorage.getItem(key) === JSON.stringify(workspace)) sessionStorage.removeItem(key);
        } catch { /* The server has confirmed this save. */ }
      } catch (error) {
        if (signal.aborted) return;
        revision.current = null;
        toast.error(error instanceof Error ? error.message : 'Sync paused. Export before reloading.', { duration: Infinity });
      } finally {
        if (!signal.aborted) setIsSyncingWorkspace(false);
      }
    });
    return pending.current;
  }

  function hydrateSession(payload: SessionResponse, interactive = false) {
    invalidateSession();
    session.current = new AbortController();
    staleTab.current = false;
    setIsSyncingWorkspace(false);
    setAuthConfig(payload.authConfig ?? DEFAULT_AUTH_CONFIG);
    setAuthUser(payload.user);
    if (interactive || new URLSearchParams(window.location.search).get('auth') === 'google-success') {
      writeStored(sessionChange, crypto.randomUUID());
    }

    if (!payload.user) {
      applyWorkspace(guestWorkspace());
      return;
    }

    const remote = normalizeWorkspaceState(payload.workspace);
    revision.current = payload.workspace?.updatedAt ?? new Date(0).toISOString();
    saved.current = content(remote);
    const owner = payload.user.id;
    try {
      const key = recoveryKey(owner);
      const raw = sessionStorage.getItem(key);
      if (raw) {
        const draft = normalizeWorkspaceState(JSON.parse(raw));
        if (content(draft) !== saved.current && window.confirm('Restore unsynced changes for this account? Sync will pause so you can export them. Cancel loads the server copy.')) {
          revision.current = null;
          applyWorkspace(draft, interactive);
          toast.warning('Sync paused. Export your edits before leaving.', { duration: Infinity });
          return;
        }
        sessionStorage.removeItem(key);
      }
    } catch { toast.warning('Browser recovery is unavailable.'); }

    if (legacyOwner === owner && isWorkspaceEmpty(remote)) {
      const legacy = guestWorkspace(true);
      if (!isWorkspaceEmpty(legacy) && window.confirm('Recover earlier browser records for this account? Sync will stay paused for review and export.')) {
        revision.current = null;
        applyWorkspace(legacy, interactive);
        toast.warning('Sync paused. Export your recovered records before leaving.', { duration: Infinity });
        return;
      }
    }
    const guest = currentWorkspace.current();
    if (interactive && !authUser && isWorkspaceEmpty(remote) && !isWorkspaceEmpty(guest)) {
      if (guest.shortlistIds.length > getShortlistLimit(payload.user)) {
        toast.warning('Guest list exceeds this plan. It remains available after sign-out.');
      } else if (window.confirm('Copy this guest workspace, including notes and reading lists, to your empty account? Only continue if this is your data.')) {
        applyWorkspace(guest, interactive);
        return;
      }
    }
    applyWorkspace(remote, interactive);
  }

  const mayWriteGuest = hasHydratedSession && !authUser;

  useEffect(() => {
    if (!mayWriteGuest || staleTab.current) return;
    if (studentProfile) {
      writeStored(guestKey(STORAGE_KEYS.studentProfile), studentProfile);
    } else {
      clearStored([guestKey(STORAGE_KEYS.studentProfile)]);
    }
  }, [mayWriteGuest, studentProfile]);

  useEffect(() => {
    if (!mayWriteGuest || staleTab.current) return;
    try {
      writeStored(guestKey(STORAGE_KEYS.professors), professors);
    } catch {
      toast.error('Browser storage full. Export your data before leaving this page.', { duration: Infinity });
    }
  }, [mayWriteGuest, professors]);

  useEffect(() => {
    if (!mayWriteGuest || staleTab.current) return;
    if (discoveryMeta) {
      writeStored(guestKey(STORAGE_KEYS.discoveryMeta), discoveryMeta);
    } else {
      clearStored([guestKey(STORAGE_KEYS.discoveryMeta)]);
    }
  }, [mayWriteGuest, discoveryMeta]);

  useEffect(() => {
    setMatches(recomputeMatches(studentProfile, professors));
  }, [studentProfile, professors]);

  useEffect(() => {
    if (!mayWriteGuest || staleTab.current) return;
    try { writeStored(guestKey(STORAGE_KEYS.matches), matches); } catch {
      clearStored([guestKey(STORAGE_KEYS.matches)]); // Derived from the profile and records on load.
    }
  }, [mayWriteGuest, matches]);

  useEffect(() => {
    if (!mayWriteGuest || staleTab.current) return;
    writeStored(guestKey(STORAGE_KEYS.shortlistIds), shortlistIds);
  }, [mayWriteGuest, shortlistIds]);

  useEffect(() => {
    if (!mayWriteGuest || staleTab.current) return;
    writeStored(guestKey(STORAGE_KEYS.comparisonIds), comparisonIds);
  }, [mayWriteGuest, comparisonIds]);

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
  const applyDiscovery = (keepPool:boolean, payload: Awaited<ReturnType<typeof discoverResearchers>>) => {
    const discovered = [...(payload.professors ?? []),...(payload.leads ?? [])];
    setProfessors(current => {
      const retained=keepPool ? current.filter(p=>p.profileOrigin==='discovery').map(p=>p.id) : [];
      return mergeDiscoveredProfessors(current,discovered,[...protectedIds.current,...retained],payload.discoveryMeta?.generatedAt);
    });
    setDiscoveryMeta(payload.discoveryMeta ?? null);
    const degraded = payload.discoveryMeta?.sources.some(source => source.source === 'openAlex' && source.status === 'degraded');
    setDiscoveryState(payload.partial || degraded ? 'partial' : discovered.length ? 'ready' : 'empty');
    return discovered.length;
  };

  const refreshRecommendations = async (profile: StudentProfile, expanded = false, keepPool = false, publications=false, page?:number) => {
    search.current?.abort();
    const controller = new AbortController();
    search.current = controller;
    const started = performance.now();
    recordUsage('discoveryStarted');
    setIsDiscoveringRecommendations(true);
    try {
      const payload = await discoverResearchers(profile, controller.signal, expanded, publications,page);
      if (controller.signal.aborted) return;
      if(publications) {
        const additions=payload.professors ?? [];
        if(additions.length) {
          setProfessors(current=>sanitizePersistedProfessors([...current,...additions]));
          setDiscoveryState(payload.partial ? 'partial' : 'ready');
        }
        const message=additions.length
          ? 'Checked '+additions.length+' researchers from publications. Related work may appear under additional leads.'
          : 'No additional publication matches. Your directory results are unchanged.';
        if(payload.partial) toast.warning((payload.discoveryMeta?.sources.some(s=>s.detail.includes('title matches only'))
          ? 'Live search unavailable. Showing cached title matches only. '
          : payload.discoveryMeta?.sources.some(s=>s.detail.includes('cached OpenAlex'))
          ? 'No usable live results. Using cached OpenAlex publications. '
          : 'Some publication sources did not respond. ')+message);
        else toast.info(message);
       } else applyDiscovery(page===undefined && (keepPool || expanded),payload);
      const sources = payload.discoveryMeta?.sources ?? [];
      const partial = payload.partial || sources.some(s => s.status === 'degraded');
      recordUsage(partial ? 'partial' : 'completed', performance.now() - started,
        sources.filter(s => s.status === 'success').length, sources.filter(s => s.status !== 'skipped').length);
    } catch (error) {
      if (controller.signal.aborted) return;
      recordUsage('failed', performance.now() - started);
      if(publications) {
        toast.error(error instanceof Error && error.name==='RateLimitError'
          ? 'Publication search reached its request limit. Try later. Your directory results are unchanged.'
          : 'Publication search unavailable. Your directory results are unchanged.');
        return;
      }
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

        hydrateSession(payload);
      } catch {
        if (!cancelled) {
          hydrateSession({user:null, workspace:null, authConfig:DEFAULT_AUTH_CONFIG});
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
      invalidateSession();
    };
  }, []);

  useEffect(() => {
    if (!hasHydratedSession || !authUser) return;
    const workspace = buildLocalWorkspace();
    const { signal } = session.current;
    if (signal.aborted) return;
    const key = recoveryKey(authUser.id);
    try {
      if (content(workspace) === saved.current && !isSyncingWorkspace) sessionStorage.removeItem(key);
      else sessionStorage.setItem(key, JSON.stringify(workspace));
    } catch { toast.warning('Recovery storage unavailable. Export unsynced edits before leaving.'); }
    const timeout = window.setTimeout(() => {
      void saveWorkspaceRemote(workspace, authUser.id, signal);
    }, 700);
    return () => window.clearTimeout(timeout);
  }, [hasHydratedSession, authUser?.id, studentProfile, professors, discoveryMeta, shortlistIds, comparisonIds]);

  useEffect(() => {
    if (view !== 'dashboard' || !bootstrapProfile?.researchInterests.trim() || bootstrapProfile.browseOnly) return;
    void refreshRecommendations(bootstrapProfile);
    const current = search.current;
    return () => current?.abort();
  }, [bootstrapProfile, view]);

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
          if (payload.paymentStatus==='paid' || payload.subscriptionStatus==='trialing') {
            toast.success('Checkout confirmed.');
          } else {
            toast.message('Payment has not been confirmed. Check your plan before trying again.');
          }
        } catch {
          toast.error('Unable to confirm checkout. Check your plan before trying again.');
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
    const normalizedProfile = normalizeStudentProfile({...profile,directoryIds:undefined,directoryQuery:undefined,directoryMore:undefined,directoryOffset:undefined,browseOnly:false});
    if (!normalizedProfile) {
      return;
    }

    recordUsage('onboardingCompleted');
    setStudentProfile(normalizedProfile);
    setView('dashboard');
    setBootstrapProfile(null);
    void refreshRecommendations(normalizedProfile);
  };

  const handleRefreshRecommendations = (expanded = false,publications=false,page?:number) => {
    if (!studentProfile) {
      return;
    }

    setBootstrapProfile(null);
    if (studentProfile.researchInterests.trim()) void refreshRecommendations(studentProfile, expanded, true,publications,page);
  };

  const handleSignup = async (name: string, email: string, password: string) => {
    const payload = await signup(name, email, password);
    hydrateSession(payload, true);
    toast.success('Account created.');
  };

  const handleLogin = async (email: string, password: string) => {
    const payload = await login(email, password);
    hydrateSession(payload, true);
    toast.success('Signed in.');
  };

  const handleSignOut = async () => {
    if (!authUser) return;
    const { signal } = session.current;
    const workspace = currentWorkspace.current();
    await saveWorkspaceRemote(workspace, authUser.id, signal);
    if (signal.aborted) return;
    if (content(currentWorkspace.current()) !== saved.current &&
        !window.confirm('Some edits are unsynced. Sign out anyway? Cancel to export first.')) return;
    try {
      await logout();
    } catch {
      toast.error('Sign-out could not be confirmed. Retry before leaving this device.');
      return;
    }
    if (signal.aborted) return;
    hydrateSession({ user: null, workspace: null, authConfig }, true);
    toast.success('Signed out.');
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

  const draftPrefix = authUser ? 'mentorfit.account-draft.' + authUser.id + '.' : guestKey('mentorfit.profile-draft.');
  const handleResetWorkspace = () => {
    if (staleTab.current) return toast.error('Reload the latest workspace before clearing it.');
    const emptyWorkspace = createEmptyWorkspaceState();

    if (!disableUsage()) toast.error('Could not clear usage statistics. Check your browser site data.');
    applyWorkspace(emptyWorkspace);
    try {
      localStorage.removeItem(draftPrefix+"saved");
      localStorage.removeItem(draftPrefix+"saved.searches");
      for (const key of Object.keys(sessionStorage)) {
        if (key.startsWith(draftPrefix)) sessionStorage.removeItem(key);
      }
    } catch {
      toast.error('Unable to remove drafts. Clear site data in your browser.');
    }
    if (!authUser) clearStored([
      guestKey(STORAGE_KEYS.studentProfile),
      guestKey(STORAGE_KEYS.professors),
      guestKey(STORAGE_KEYS.matches),
      guestKey(STORAGE_KEYS.discoveryMeta),
      guestKey(STORAGE_KEYS.shortlistIds),
      guestKey(STORAGE_KEYS.comparisonIds),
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
    if (shortlistIds.includes(professorId)) {
      const previous=professors.find(p=>p.id===professorId)?.application;
      const owner=session.current;
      toast.success('Removed from shortlist.', {action:{label:'Undo',onClick:()=>{
        if(owner!==session.current || owner.signal.aborted)return;
        const workspace=currentWorkspace.current();
        const record=workspace.professors.find(p=>p.id===professorId);
        if(!record || workspace.shortlistIds.includes(professorId))return;
        if(workspace.shortlistIds.length>=limit){toast.error('Your saved list is full.');return}
        if(previous && !record.application)setProfessors(rows=>rows.map(p=>p.id===professorId?{...p,application:previous}:p));
        setShortlistIds(ids=>Array.from(new Set([...ids,professorId])));
      }}});
    } else if(shortlistIds.length < limit) recordUsage('shortlistSaved');
    setShortlistIds((current) => {
      if (current.includes(professorId)) {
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

  // A listing provides identity evidence only. Never infer applicant interests from it.
  const [selecting,setSelecting]=useState(false);
  const selectAdvisor:AdvisorAction = async (person,action) => {
    if(selecting) throw Error('An advisor selection is already in progress.');
    setSelecting(true);
    try {await addAdvisor(person,action)} finally {setSelecting(false)}
  };

  function showFaculty(query:string,country:string,doctoral:boolean,rows:Supervisor[],more:boolean,offset:number,indexFilters?:StudentProfile['indexFilters']) {
    if (staleTab.current) return;
    const base=studentProfile ?? {...guestProfile('','',false),browseOnly:true};
    const profile={...base,indexFilters,directoryQuery:query,directoryMore:more,directoryOffset:offset,
      preferredCountries:normalizePreferredCountries([country]),doctoralOnly:doctoral};
    const records:Professor[]=rows.map(row=>row.candidate ?? ({
      id:'roster-'+encodeURIComponent([row.name,row.institution].join('|')), fullName:row.name,
      institution:row.institution, department:row.grant?'':row.field, countryCode:row.country, directory:row,
      profileOrigin:'discovery',sourceType:row.grant?undefined:'Faculty Page',retrievedAt:row.checked,urls:{faculty:row.profileUrl},publications:row.research?.publications??[],
    }));
    search.current?.abort();
    setIsDiscoveringRecommendations(false);
    setBootstrapProfile(null);
    setStudentProfile({...profile,directoryIds:records.map(p=>p.id)});
    setProfessors(current=>mergeDiscoveredProfessors(current,records,protectedIds.current));
    setDiscoveryMeta(null);
    setDiscoveryState(rows.length?'ready':'empty');
    setView('dashboard');
  }

  const openUrl = async (url:string) => {
    if (selecting) return;
    const existing=professors.find(p=>Object.values(p.urls).includes(url));
    if(existing) {
      location.hash='researcher/'+encodeURIComponent(existing.id);
      setView('dashboard');
      return;
    }
    setSelecting(true);
    try { await addAdvisor(url,'View profile') } finally { setSelecting(false) }
  };
  const addAdvisor = async (person:Parameters<AdvisorAction>[0] | string,action:string) => {
    const profile=studentProfile ?? {...guestProfile('','',false),browseOnly:true};
    const signal=session.current.signal;
    const p=typeof person!=='string' && person.candidate ? person.candidate : (await ingestProfessorUrl(typeof person==='string'?person:person.source,profile,signal,typeof person==='string'?undefined:person)).professor;
    if(signal.aborted || staleTab.current) throw Error('Workspace changed.');
    const {professors,shortlistIds,comparisonIds}=currentWorkspace.current();
    const prior=professors.find(old=>old.id===p.id);
    const publications=[...new Map([...p.publications,...(prior?.publications??[])].map(item=>[item.id,item])).values()];
    const pool=mergeProfessorPool(professors.filter(old=>old.id!==p.id),{...prior,...p,publications});
    const record=pool.find(item=>item.id===p.id) ?? pool.find(item=>p.directory && item.directory?.name===p.directory.name &&
      item.directory.institution===p.directory.institution && item.directory.source===p.directory.source) ?? pool.find(item=>item.identityResolution?.identifiers.openAlexId &&
      item.identityResolution.identifiers.openAlexId===p.identityResolution?.identifiers.openAlexId);
    if (!record || staleTab.current) throw Error('Refresh the workspace before selecting this advisor.');
    if (!studentProfile) {
      setStudentProfile(profile);
      setBootstrapProfile(null);
      toast.message('Add your interests in your Research brief to assess research alignment.');
    }
    setProfessors(pool);
    if(action==='Save' && !shortlistIds.includes(record.id)) handleToggleShortlist(record.id);
    if(action==='Compare' && !comparisonIds.includes(record.id)) handleToggleComparison(record.id);
    if(action!=='View profile') return;
    location.hash='researcher/'+encodeURIComponent(record.id);
    setView('dashboard');
  };

  return {
    showFaculty, openUrl, view,
    studentProfile,
    professors,
    matches,
    discoveryMeta,
    shortlistIds,
    comparisonIds,
    authUser,
    authConfig,
    isAuthLoading, draftPrefix,
    isSyncingWorkspace, selecting,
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
      selectAdvisor, handleStart,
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
