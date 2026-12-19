import { useDeferredValue, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Activity, Bookmark, GraduationCap, GitCompareArrows, Loader2, LogOut, Menu, RefreshCw, Settings, Sparkles, UserRound, Users, X } from 'lucide-react';
import { toast } from 'sonner';

import type { AuthUser, DiscoveryMeta, MatchResult, Professor, StudentProfile } from '@/types';
import { mergeProfessorPool, recomputeMatches } from '@/lib/recommendations';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ComparisonView } from './ComparisonView';
import { ProfessorCard } from './ProfessorCard';
import { ThemeToggle } from './ThemeToggle';
import { ManualProfessorDialog } from './dashboard/ManualProfessorDialog';
import { ProfileSummaryHeader } from './dashboard/ProfileSummaryHeader';
import { ResearcherDetailPanel } from './dashboard/ResearcherDetailPanel';
import { ResultsToolbar, type ConfidenceFilter, type SortMode, type SourceFilter } from './dashboard/ResultsToolbar';

function getShortlistLimit(user: AuthUser | null): number {
  return user?.plan === 'pro' ? 40 : 5;
}

function getComparisonLimit(user: AuthUser | null): number {
  return user?.plan === 'pro' ? 4 : 2;
}

export function Dashboard({
  studentProfile,
  professors,
  setProfessors,
  matches,
  setMatches,
  discoveryMeta,
  discoveryState,
  shortlistIds,
  comparisonIds,
  authUser,
  isDiscoveringRecommendations,
  isSyncingWorkspace,
  onSetShortlistIds,
  onSetComparisonIds,
  onToggleShortlist,
  onToggleComparison,
  onRefreshRecommendations,
  onEditProfile,
  onResetWorkspace,
  onOpenAuth,
  onOpenPricing,
  onOpenBuildStatus,
  onSignOut,
  onDownloadReport,
}: {
  studentProfile: StudentProfile;
  professors: Professor[];
  setProfessors: (value: Professor[]) => void;
  matches: MatchResult[];
  setMatches: (value: MatchResult[]) => void;
  discoveryMeta: DiscoveryMeta | null;
  shortlistIds: string[];
  comparisonIds: string[];
  authUser: AuthUser | null;
  discoveryState: 'idle' | 'ready' | 'empty' | 'partial' | 'error';
  isDiscoveringRecommendations: boolean;
  isSyncingWorkspace: boolean;
  onSetShortlistIds: (value: string[]) => void;
  onSetComparisonIds: (value: string[]) => void;
  onToggleShortlist: (professorId: string) => void;
  onToggleComparison: (professorId: string) => void;
  onRefreshRecommendations: () => void;
  onEditProfile: () => void;
  onResetWorkspace: () => void;
  onOpenAuth: () => void;
  onOpenPricing: () => void;
  onOpenBuildStatus: () => void;
  onSignOut: () => void;
  onDownloadReport: (professor: Professor, match: MatchResult) => void;
}) {
  const headerButtonClassName = 'border-white/10 bg-white/10 text-white hover:bg-white/15';
  const [activeTab, setActiveTab] = useState<'ranked' | 'shortlist' | 'compare'>('ranked');
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [confidenceFilter, setConfidenceFilter] = useState<ConfidenceFilter>('all');
  const [sortMode, setSortMode] = useState<SortMode>('overall');
  const [manualDialogOpen, setManualDialogOpen] = useState(false);
  const [activeProfessorId, setActiveProfessorId] = useState<string | null>(null);
  const [detailDialogOpen, setDetailDialogOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [isWideLayout, setIsWideLayout] = useState(() => typeof window !== 'undefined' && window.matchMedia('(min-width: 1280px)').matches);

  useEffect(() => {
    const query = window.matchMedia('(min-width: 1280px)');
    const updateLayout = () => setIsWideLayout(query.matches);
    updateLayout();
    query.addEventListener('change', updateLayout);
    return () => query.removeEventListener('change', updateLayout);
  }, []);

  const deferredSearch = useDeferredValue(search.trim().toLowerCase());
  const shortlistedIds = new Set(shortlistIds);
  const comparisonIdSet = new Set(comparisonIds);
  const professorMap = useMemo(
    () => new Map(professors.map((professor) => [professor.id, professor])),
    [professors],
  );

  const rankedMatches = useMemo(() => {
    const baseMatches = activeTab === 'shortlist'
      ? matches.filter((match) => shortlistedIds.has(match.professorId))
      : matches;

    const filtered = baseMatches.filter((match) => {
      const professor = professorMap.get(match.professorId);
      if (!professor) {
        return false;
      }

      if (sourceFilter === 'discovery' && professor.profileOrigin !== 'discovery') {
        return false;
      }

      if (sourceFilter === 'manual' && professor.profileOrigin !== 'user') {
        return false;
      }

      if (confidenceFilter === 'high' && match.confidence < 0.82) {
        return false;
      }

      if (confidenceFilter === 'moderate' && (match.confidence < 0.62 || match.confidence >= 0.82)) {
        return false;
      }

      if (confidenceFilter === 'review' && match.confidence >= 0.62) {
        return false;
      }

      if (!deferredSearch) {
        return true;
      }

      const searchPool = [
        professor.fullName,
        professor.institution,
        professor.department,
        professor.country,
        professor.bio,
        professor.publications.flatMap((publication) => publication.keywords).join(' '),
        professor.publications.flatMap((publication) => publication.methods).join(' '),
        match.evidence.join(' '),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return searchPool.includes(deferredSearch);
    });

    return [...filtered].sort((left, right) => {
      const leftProfessor = professorMap.get(left.professorId);
      const rightProfessor = professorMap.get(right.professorId);

      if (!leftProfessor || !rightProfessor) {
        return 0;
      }

      switch (sortMode) {
        case 'confidence':
          return right.evidenceConfidenceScore - left.evidenceConfidenceScore;
        case 'topic':
          return right.subscores.topic - left.subscores.topic;
        case 'methods':
          return right.subscores.methods - left.subscores.methods;
        case 'activity':
          return right.subscores.activity - left.subscores.activity;
        case 'name':
          return leftProfessor.fullName.localeCompare(rightProfessor.fullName);
        case 'overall':
        default:
          return right.overallScore - left.overallScore;
      }
    });
  }, [activeTab, confidenceFilter, deferredSearch, matches, professorMap, shortlistedIds, sortMode, sourceFilter]);

  const detailProfessorId = rankedMatches.some((match) => match.professorId === activeProfessorId)
    ? activeProfessorId
    : rankedMatches[0]?.professorId;
  const detailMatch = detailProfessorId ? rankedMatches.find((match) => match.professorId === detailProfessorId) ?? null : null;
  const detailProfessor = detailMatch ? professorMap.get(detailMatch.professorId) ?? null : null;
  const averageEvidenceConfidence = matches.length > 0
    ? Math.round(matches.reduce((total, match) => total + match.evidenceConfidenceScore, 0) / matches.length)
    : 0;
  const highConfidenceCount = matches.filter((match) => match.evidenceConfidenceScore >= 82).length;
  const comparedProfessors = comparisonIds
    .map((professorId) => professorMap.get(professorId))
    .filter((professor): professor is Professor => Boolean(professor));

  const handleDeleteProfessor = (professorId: string) => {
    setProfessors(professors.filter((professor) => professor.id !== professorId));
    setMatches(matches.filter((match) => match.professorId !== professorId));
    onSetShortlistIds(shortlistIds.filter((id) => id !== professorId));
    onSetComparisonIds(comparisonIds.filter((id) => id !== professorId));
    if (activeProfessorId === professorId) {
      setActiveProfessorId(null);
    }
    toast.success('Professor removed from your workspace.');
  };

  const handleManualProfessorAdd = (professor: Professor, match: MatchResult) => {
    const nextProfessors = mergeProfessorPool(professors, professor);
    const nextMatches = recomputeMatches(studentProfile, nextProfessors);
    const addedProfessor = nextProfessors.find((entry) => entry.id === professor.id)
      ?? nextProfessors.find((entry) => entry.fullName === professor.fullName)
      ?? professor;

    setProfessors(nextProfessors);
    setMatches(nextMatches.length > 0 ? nextMatches : upsertMatch(matches, { ...match, professorId: addedProfessor.id }));
    onSetComparisonIds(uniqueLast([...comparisonIds, addedProfessor.id], getComparisonLimit(authUser)));
    setActiveProfessorId(addedProfessor.id);
    toast.success(`Added ${addedProfessor.fullName} to your ranking pool.`);
  };

  return (
    <div className="mf-shell flex h-screen flex-col overflow-hidden bg-background">
      <header className="mf-topbar flex min-h-[64px] flex-shrink-0 flex-wrap items-center justify-between gap-2 px-4 py-3 text-white lg:h-[64px] lg:flex-nowrap lg:px-6 lg:py-0">
        <div className="flex min-w-0 items-center gap-3 font-bold tracking-tight">
          <div className="flex size-9 items-center justify-center rounded-xl border border-white/10 bg-white/10 text-accent">
            <GraduationCap className="size-5" />
          </div>
          <div className="min-w-0">
            <span className="hidden text-lg leading-tight sm:block">MentorFit</span>
            <span className="hidden truncate text-xs font-medium text-white/55 md:block">{studentProfile.name} / {studentProfile.field}</span>
          </div>
        </div>

        <div className="hidden flex-1 items-center justify-center xl:flex">
          <span className="rounded-full border border-white/10 bg-white/[0.05] px-3 py-1.5 text-xs font-medium tracking-wide text-white/55">Evidence-based advisor search</span>
        </div>

        <div className="flex min-w-0 max-w-full items-center gap-2 overflow-x-auto">
          {authUser ? (
            <div className="hidden rounded-full border border-white/10 bg-white/10 px-4 py-1.5 text-sm lg:flex lg:items-center lg:gap-2">
              <UserRound className="size-4" />
              {authUser.name} • {authUser.plan.toUpperCase()}
            </div>
          ) : null}

          <ThemeToggle className={headerButtonClassName} />

          <Button onClick={() => setMobileMenuOpen(true)} size="icon" variant="outline" className={`${headerButtonClassName} sm:hidden`} title="Workspace menu" aria-label="Workspace menu">
            <Menu className="size-4" />
          </Button>

          {!authUser ? (
            <Button onClick={onOpenAuth} size="sm" variant="outline" className={`${headerButtonClassName} hidden sm:inline-flex`}>
              Create Account
            </Button>
          ) : (
            <Button onClick={onSignOut} size="sm" variant="outline" className={`${headerButtonClassName} hidden sm:inline-flex`}>
              <LogOut className="mr-2 size-4" />
              Sign Out
            </Button>
          )}

          <Button onClick={onOpenPricing} size="sm" variant="outline" className={`${headerButtonClassName} hidden sm:inline-flex`}>
            <Sparkles className="mr-2 size-4" />
            {authUser?.plan === 'pro' ? 'Plan' : 'Pricing'}
          </Button>

          <Button onClick={onOpenBuildStatus} size="icon" variant="outline" className={`${headerButtonClassName} hidden md:inline-flex`} title="Service status">
            <Activity className="size-4" />
          </Button>

          <Button onClick={onEditProfile} size="icon" variant="outline" className={`${headerButtonClassName} hidden md:inline-flex`} disabled={isDiscoveringRecommendations} title="Edit profile">
            <Settings className="size-4" />
          </Button>

          <Button onClick={onRefreshRecommendations} size="icon" variant="outline" className={`${headerButtonClassName} hidden lg:inline-flex`} disabled={isDiscoveringRecommendations} title="Refresh pool">
            {isDiscoveringRecommendations ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
          </Button>

          <Button onClick={() => setManualDialogOpen(true)} size="sm" className="bg-accent text-accent-foreground hover:bg-accent/90">
            Evaluate Professor
          </Button>
        </div>
      </header>

      <nav className="flex flex-shrink-0 items-center gap-1 overflow-x-auto border-b border-border bg-card/80 px-4 py-2 backdrop-blur lg:px-6">
        <WorkspaceTab label="Results" count={matches.length} active={activeTab === 'ranked'} onClick={() => setActiveTab('ranked')} />
        <WorkspaceTab label="Shortlist" count={shortlistIds.length} active={activeTab === 'shortlist'} onClick={() => setActiveTab('shortlist')} />
        <WorkspaceTab label="Compare" count={comparisonIds.length} active={activeTab === 'compare'} onClick={() => setActiveTab('compare')} />
        <span className="mx-2 hidden h-4 w-px bg-border sm:block" />
        <button type="button" onClick={onEditProfile} className="hidden rounded-lg px-3 py-1.5 text-xs font-medium text-muted-foreground transition hover:bg-white/[0.06] hover:text-foreground sm:block">Edit profile</button>
        <button type="button" onClick={() => setResetDialogOpen(true)} className="hidden rounded-lg px-3 py-1.5 text-xs font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground sm:block">Reset workspace</button>
        <span className="ml-auto hidden text-xs text-muted-foreground lg:block">{isSyncingWorkspace ? 'Syncing workspace' : `${shortlistIds.length}/${getShortlistLimit(authUser)} shortlisted`}</span>
      </nav>

      <main className="mf-scrollbar flex-1 overflow-y-auto p-4 lg:p-6">
          <div className="mx-auto max-w-[1520px] space-y-6">
            <AnimatePresence mode="wait">
              {activeTab === 'compare' ? (
                <motion.div key="compare" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  <ComparisonView
                    profile={studentProfile}
                    professors={professors.filter((professor) => comparisonIdSet.has(professor.id))}
                    matches={matches.filter((match) => comparisonIdSet.has(match.professorId))}
                  />
                </motion.div>
              ) : (
                <motion.div key={activeTab} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-6">
                  <ProfileSummaryHeader
                    studentProfile={studentProfile}
                    professors={professors}
                    shortlistCount={shortlistIds.length}
                    shortlistLimit={getShortlistLimit(authUser)}
                    discoveryMeta={discoveryMeta}
                  />

                  <ResultsToolbar
                    search={search}
                    sourceFilter={sourceFilter}
                    confidenceFilter={confidenceFilter}
                    sortMode={sortMode}
                    onSearchChange={setSearch}
                    onSourceFilterChange={setSourceFilter}
                    onConfidenceFilterChange={setConfidenceFilter}
                    onSortModeChange={setSortMode}
                  />

                  <section className="border-y border-white/10 py-5">
                    <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
                      <div>
                        <p className="text-xl font-semibold">
                          {activeTab === 'shortlist' ? 'Shortlisted researchers' : 'Ranked researchers'}
                        </p>
                        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
                          <span className="sm:hidden">{activeTab === 'shortlist' ? 'Your saved longlist with confidence and caveats.' : 'Fit, evidence confidence, and caveats stay separate.'}</span>
                          <span className="hidden sm:inline">{activeTab === 'shortlist'
                            ? 'This is the longlist you deliberately saved. Confidence and caveats stay visible so you can review the trust level before outreach.'
                            : 'Use ranking, trust signals, and compare selection together. A strong score does not remove the need for manual judgment.'}</span>
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-sm">
                        <span className="text-muted-foreground"><strong className="text-foreground">{rankedMatches.length}</strong> shown</span>
                        <span className="text-muted-foreground"><strong className="text-foreground">{highConfidenceCount}</strong> high evidence</span>
                      </div>
                    </div>
                  </section>

                  <ComparisonTray
                    professors={comparedProfessors}
                    limit={getComparisonLimit(authUser)}
                    onRemove={onToggleComparison}
                    onCompare={() => setActiveTab('compare')}
                    onClear={() => onSetComparisonIds([])}
                  />

                  <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
                    <div className="space-y-4">
                      {activeTab !== 'shortlist' && !isDiscoveringRecommendations && (discoveryState === 'error' || discoveryState === 'partial') && (
                        <section role="status" className="rounded-2xl border border-border bg-card p-5">
                          <h3 className="font-semibold">{discoveryState === 'error' ? 'Researcher search is unavailable' : 'Some research sources didn’t load'}</h3>
                          <p className="mt-1 text-sm text-muted-foreground">
                            {discoveryState === 'error' ? 'Your profile and saved researchers are still here. Try again in a moment.' : 'Any available results are shown below. Try again to check for more.'}
                          </p>
                          <Button className="mt-3" onClick={onRefreshRecommendations}>Try search again</Button>
                        </section>
                      )}
                      {rankedMatches.length === 0 ? (
                        (activeTab === 'shortlist' || isDiscoveringRecommendations || !['error','partial'].includes(discoveryState)) && (
                        <EmptyState
                          isDiscoveringRecommendations={isDiscoveringRecommendations}
                          isShortlistView={activeTab === 'shortlist'}
                          hasCompletedSearch={discoveryState === 'empty'}
                          onEditProfile={onEditProfile}
                          hasFilters={Boolean(search || sourceFilter !== 'all' || confidenceFilter !== 'all')}
                        />)
                      ) : (
                        rankedMatches.map((match, index) => {
                          const professor = professorMap.get(match.professorId);
                          if (!professor) {
                            return null;
                          }

                          return (
                            <div key={professor.id}>
                              <ProfessorCard
                                profile={studentProfile}
                                professor={professor}
                                match={match}
                                rank={index + 1}
                                isCompared={comparisonIdSet.has(professor.id)}
                                isShortlisted={shortlistedIds.has(professor.id)}
                                onOpenDetails={() => {
                                  setActiveProfessorId(professor.id);
                                  setDetailDialogOpen(true);
                                }}
                                onToggleComparison={() => onToggleComparison(professor.id)}
                                onToggleShortlist={() => onToggleShortlist(professor.id)}
                                onDelete={(event) => {
                                  event.stopPropagation();
                                  handleDeleteProfessor(professor.id);
                                }}
                              />
                            </div>
                          );
                        })
                      )}
                    </div>

                    {isWideLayout ? <div>
                      {detailMatch && detailProfessor ? (
                        <div className="sticky top-4">
                          <ResearcherDetailPanel
                            professor={detailProfessor}
                            match={detailMatch}
                            isShortlisted={shortlistedIds.has(detailProfessor.id)}
                            isCompared={comparisonIdSet.has(detailProfessor.id)}
                            canToggleShortlist={shortlistIds.length < getShortlistLimit(authUser) || shortlistedIds.has(detailProfessor.id)}
                            canToggleComparison={comparisonIds.length < getComparisonLimit(authUser) || comparisonIdSet.has(detailProfessor.id)}
                            onToggleShortlist={() => onToggleShortlist(detailProfessor.id)}
                            onToggleComparison={() => onToggleComparison(detailProfessor.id)}
                            onDownloadReport={() => onDownloadReport(detailProfessor, detailMatch)}
                          />
                        </div>
                      ) : (
                        <div className="mf-panel rounded-2xl border-dashed p-8 text-sm text-muted-foreground">
                          Select a researcher to see why they fit, what the public evidence says, and which caveats still need manual review.
                        </div>
                      )}
                    </div> : null}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
      </main>

      <ManualProfessorDialog
        open={manualDialogOpen}
        studentProfile={studentProfile}
        onClose={() => setManualDialogOpen(false)}
        onAddProfessor={handleManualProfessorAdd}
      />

      <Dialog open={detailDialogOpen} onOpenChange={setDetailDialogOpen}>
        <DialogContent className="max-h-[92svh] overflow-y-auto p-4 sm:max-w-2xl xl:hidden">
          <DialogHeader className="pr-10">
            <DialogTitle>{detailProfessor ? `${detailProfessor.fullName} evidence dossier` : 'Researcher evidence dossier'}</DialogTitle>
            <DialogDescription>Review fit, source confidence, public evidence, and the checks still needed before outreach.</DialogDescription>
          </DialogHeader>
          {detailMatch && detailProfessor ? (
            <ResearcherDetailPanel
              professor={detailProfessor}
              match={detailMatch}
              isShortlisted={shortlistedIds.has(detailProfessor.id)}
              isCompared={comparisonIdSet.has(detailProfessor.id)}
              canToggleShortlist={shortlistIds.length < getShortlistLimit(authUser) || shortlistedIds.has(detailProfessor.id)}
              canToggleComparison={comparisonIds.length < getComparisonLimit(authUser) || comparisonIdSet.has(detailProfessor.id)}
              onToggleShortlist={() => onToggleShortlist(detailProfessor.id)}
              onToggleComparison={() => onToggleComparison(detailProfessor.id)}
              onDownloadReport={() => onDownloadReport(detailProfessor, detailMatch)}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
        <DialogContent className="sm:hidden">
          <DialogHeader>
            <DialogTitle>Workspace menu</DialogTitle>
            <DialogDescription>Manage your profile, discovery pool, account, and service settings.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <MobileMenuAction label="Edit profile" icon={<Settings className="size-4" />} onClick={() => { setMobileMenuOpen(false); onEditProfile(); }} disabled={isDiscoveringRecommendations} />
            <MobileMenuAction label="Refresh researcher pool" icon={isDiscoveringRecommendations ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />} onClick={() => { setMobileMenuOpen(false); onRefreshRecommendations(); }} disabled={isDiscoveringRecommendations} />
            <MobileMenuAction label="Service status" icon={<Activity className="size-4" />} onClick={() => { setMobileMenuOpen(false); onOpenBuildStatus(); }} />
            <MobileMenuAction label={authUser?.plan === 'pro' ? 'Current plan' : 'Plans and pricing'} icon={<Sparkles className="size-4" />} onClick={() => { setMobileMenuOpen(false); onOpenPricing(); }} />
            {authUser ? (
              <MobileMenuAction label="Sign out" icon={<LogOut className="size-4" />} onClick={() => { setMobileMenuOpen(false); onSignOut(); }} />
            ) : (
              <MobileMenuAction label="Create account" icon={<UserRound className="size-4" />} onClick={() => { setMobileMenuOpen(false); onOpenAuth(); }} />
            )}
            <MobileMenuAction label="Reset workspace" destructive icon={<X className="size-4" />} onClick={() => { setMobileMenuOpen(false); setResetDialogOpen(true); }} />
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={resetDialogOpen} onOpenChange={setResetDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset this workspace?</DialogTitle>
            <DialogDescription>This removes your research profile, researcher pool, shortlist, and comparison selection from this browser{authUser ? ' and your synced account' : ''}. This action cannot be undone.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => setResetDialogOpen(false)}>Cancel</Button>
            <Button
              variant="destructive"
              onClick={() => {
                setResetDialogOpen(false);
                onResetWorkspace();
              }}
            >
              Reset workspace
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function MobileMenuAction({ label, icon, onClick, disabled, destructive = false }: { label: string; icon: ReactNode; onClick: () => void; disabled?: boolean; destructive?: boolean }) {
  return (
    <Button variant={destructive ? 'destructive' : 'outline'} className="h-11 justify-start px-3" onClick={onClick} disabled={disabled}>
      {icon}
      {label}
    </Button>
  );
}

function upsertProfessor(existing: Professor[], incoming: Professor) {
  const duplicate = existing.find((professor) => professor.id === incoming.id);
  if (!duplicate) {
    return [...existing, incoming];
  }

  return existing.map((professor) => (professor.id === incoming.id ? incoming : professor));
}

function upsertMatch(existing: MatchResult[], incoming: MatchResult) {
  const duplicate = existing.find((match) => match.professorId === incoming.professorId);
  if (!duplicate) {
    return [...existing, incoming];
  }

  return existing.map((match) => (match.professorId === incoming.professorId ? incoming : match));
}

function uniqueLast(values: string[], limit: number) {
  return [...new Set(values)].slice(-limit);
}

function ComparisonTray({
  professors,
  limit,
  onRemove,
  onCompare,
  onClear,
}: {
  professors: Professor[];
  limit: number;
  onRemove: (professorId: string) => void;
  onCompare: () => void;
  onClear: () => void;
}) {
  const selectedCount = professors.length;
  const ready = selectedCount >= 2;

  if (selectedCount === 0) {
    return (
      <section className="flex items-center gap-3 border-y border-border py-3 text-sm" aria-label="Comparison selection">
        <GitCompareArrows className="size-4 shrink-0 text-muted-foreground" />
        <p className="text-muted-foreground"><span className="font-semibold text-foreground">Build a comparison:</span> select Compare on any two researcher cards.</p>
      </section>
    );
  }

  return (
    <section className={`rounded-2xl border p-4 ${ready ? 'border-accent/35 bg-accent/[0.07]' : 'border-border bg-card/45'}`} aria-label="Comparison selection">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3">
          <div className={`mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl ${ready ? 'bg-accent text-accent-foreground' : 'bg-white/[0.07] text-muted-foreground'}`}>
            <GitCompareArrows className="size-4" />
          </div>
          <div>
            <p className="text-sm font-semibold">{ready ? 'Comparison ready' : 'Build a comparison'}</p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {ready
                ? `${selectedCount} researchers are ready for side-by-side review.`
                : `Choose ${2 - selectedCount} more researcher${2 - selectedCount === 1 ? '' : 's'} to compare fit, evidence, and caveats.`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedCount > 0 ? (
            <Button variant="ghost" size="sm" onClick={onClear} className="text-muted-foreground hover:text-foreground">
              Clear
            </Button>
          ) : null}
          <Button size="sm" onClick={onCompare} disabled={!ready}>
            <GitCompareArrows className="mr-2 size-4" />
            {ready ? `Compare ${selectedCount} researchers` : 'Compare selected'}
          </Button>
        </div>
      </div>

      {selectedCount > 0 ? (
        <div className="mt-3 flex flex-wrap gap-2 border-t border-white/10 pt-3">
          {professors.map((professor) => (
            <span key={professor.id} className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-black/20 py-1 pl-3 pr-1 text-xs font-medium text-foreground">
              {professor.fullName}
              <button
                type="button"
                onClick={() => onRemove(professor.id)}
                className="rounded-full p-1 text-muted-foreground transition hover:bg-white/10 hover:text-foreground"
                aria-label={`Remove ${professor.fullName} from comparison`}
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
          {selectedCount < limit ? (
            <span className="self-center text-xs text-muted-foreground">Up to {limit} researchers can be compared.</span>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function WorkspaceTab({
  label,
  count,
  active,
  onClick,
}: {
  label: string;
  count: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-semibold transition ${
        active ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:bg-white/[0.06] hover:text-foreground'
      }`}
    >
      {label}
      <span className={`rounded-md px-1.5 py-0.5 text-[11px] ${active ? 'bg-black/15' : 'bg-white/[0.07]'}`}>{count}</span>
    </button>
  );
}

function EmptyState({
  isDiscoveringRecommendations,
  isShortlistView,
  hasCompletedSearch,
  onEditProfile,
  hasFilters,
}: {
  isDiscoveringRecommendations: boolean;
  isShortlistView: boolean;
  hasCompletedSearch: boolean;
  onEditProfile: () => void;
  hasFilters: boolean;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-border bg-card/40 py-20 text-center">
      <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full border border-white/10 bg-white/[0.04]">
        {isDiscoveringRecommendations ? <Loader2 className="size-6 animate-spin text-muted-foreground" /> : <Users className="size-6 text-muted-foreground" />}
      </div>
      <h3 className="mb-1 text-lg font-bold">
        {isDiscoveringRecommendations
          ? 'Building the researcher pool'
          : isShortlistView
            ? 'No one is in your shortlist yet'
            : hasFilters
              ? 'No researchers match the current filters'
              : hasCompletedSearch ? 'No researchers matched this search' : 'No researchers available'}
      </h3>
      <p className="mx-auto max-w-sm text-sm text-muted-foreground">
        {isDiscoveringRecommendations
          ? 'Checking OpenAlex, ORCID, public profile pages, and available funding evidence. You can still edit your profile or evaluate a known professor while this runs.'
          : isShortlistView
            ? 'Use Add to shortlist from the ranked results or the researcher detail panel to build your saved longlist.'
            : hasFilters
              ? 'Clear the search or filters to widen the visible pool.'
              : hasCompletedSearch ? 'Try a broader research topic or remove a country restriction.' : 'Refresh the pool or manually evaluate a professor URL to populate the results.'}
      </p>
      {!isDiscoveringRecommendations && !isShortlistView && !hasFilters && hasCompletedSearch && (
        <Button className="mt-4" onClick={onEditProfile}>Edit search</Button>
      )}
    </div>
  );
}
