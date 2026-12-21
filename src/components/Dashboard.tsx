import { getCountryLabel } from '@/lib/countries';
import { doctoral } from '@/lib/relevance';
import { ResearchProfiles } from './ResearchProfiles';
import { ingestProfessorUrl } from '@/lib/api';
import { FacultyDirectory } from './FacultyDirectory';
import { UsageControls } from './UsageControls';
import { recordUsage } from '@/lib/usage';
import { getShortlistLimit, MAX_COMPARISON_SIZE } from '@/lib/workspace';
import { useEffect, useDeferredValue, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Activity, Bookmark, GraduationCap, GitCompareArrows, Loader2, LogOut, Menu, RefreshCw, Settings, Sparkles, UserRound, Users, X } from 'lucide-react';
import { toast } from 'sonner';

import type { AuthUser, DiscoveryMeta, MatchResult, Professor, StudentProfile } from '@/types';
import { mergeProfessorPool, recomputeMatches } from '@/lib/recommendations';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ApplicationEditor, SavedTools } from './dashboard/Applications';
import { application, download } from '@/lib/applications';
import { ComparisonView } from './ComparisonView';
import { ProfessorCard } from './ProfessorCard';
import { ThemeToggle } from './ThemeToggle';
import { ManualProfessorDialog } from './dashboard/ManualProfessorDialog';
import { ProfileSummaryHeader } from './dashboard/ProfileSummaryHeader';
import { ResearcherDetailPanel } from './dashboard/ResearcherDetailPanel';
import { ResultsToolbar, type ConfidenceFilter, type SortMode, type SourceFilter } from './dashboard/ResultsToolbar';



export function Dashboard({
  facultyIndex, brazilIndex, profileKey,onRunProfile,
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
  accountsEnabled,
  onOpenAuth,
  onOpenPricing,
  onOpenBuildStatus,
  onSignOut,
  onDownloadReport,
}: {
  profileKey:string; onRunProfile:(p:StudentProfile)=>void;
  facultyIndex?: boolean;
  brazilIndex?: boolean;
  studentProfile: StudentProfile;
  professors: Professor[];
  setProfessors: (value: Professor[] | ((current: Professor[]) => Professor[])) => void;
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
  onRefreshRecommendations: (expanded?: boolean) => void;
  onEditProfile: () => void;
  onResetWorkspace: () => void;
  accountsEnabled: boolean;
  onOpenAuth: () => void;
  onOpenPricing: () => void;
  onOpenBuildStatus: () => void;
  onSignOut: () => void;
  onDownloadReport: (professor: Professor, match: MatchResult) => void;
}) {
  const [filters, setFilters] = useState({ alignment: '', country: '', method: '', department: '', funding: '' });
  const [briefOpen, setBriefOpen] = useState(false);
  const [stage, setStage] = useState('');
  const [reading, setReading] = useState(false);
  const updateProfessor = (id: string, changes: Partial<Professor>) => {
    const previous = professors.find(p => p.id === id)?.application;
    if (changes.application && !previous) recordUsage('applicationCreated');
    if (changes.application?.stage === 'Submitted' && previous?.stage !== 'Submitted') recordUsage('submitted');
    setProfessors(current => current.map(p => p.id === id ? { ...p, ...changes } : p));
  };
  const [activeTab, setActiveTab] = useState<'ranked' | 'shortlist' | 'compare'>('ranked');
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [confidenceFilter, setConfidenceFilter] = useState<ConfidenceFilter>('all');
  const [sortMode, setSortMode] = useState<SortMode>('overall');
  const [manualDialogOpen, setManualDialogOpen] = useState(false);
  const [activeProfessorId, setActiveProfessorId] = useState<string | null>(null);
  const trigger=useRef<string | null>(null);
  const [doctoralOnly,setDoctoralOnly]=useState(false);
  const dossierHeading = useRef<HTMLHeadingElement>(null);
  const [detailDialogOpen, setDetailDialogOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const hasFilters = Boolean(doctoralOnly || (activeTab === 'shortlist' && (stage || reading)) || Object.values(filters).some(Boolean) || search || sourceFilter !== 'all' || confidenceFilter !== 'all');
  const clearFilters = () => {
    setDoctoralOnly(false); setStage(''); setReading(false);
    setFilters({ alignment: '', country: '', method: '', department: '', funding: '' });
    setSearch('');
    setSourceFilter('all');
    setConfidenceFilter('all');
  };
  const returnToDiscovery = () => {
    clearFilters();
    setActiveTab('ranked');
  };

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

      if (activeTab === 'shortlist') {
        const plan = application(professor);
        if (stage && plan.stage !== stage) return false;
        if (reading && !plan.papers.length) return false;
      }
      if (doctoralOnly && !doctoral(professor)) return false;
      if (filters.alignment && match.assessment?.group !== filters.alignment) return false;
      if (activeTab === 'ranked' && match.assessment?.geography === 'Outside selected region' && professor.profileOrigin === 'discovery') return false;
      if (filters.country && professor.country !== filters.country) return false;
      if (filters.department && professor.department !== filters.department) return false;
      if (filters.method && !professor.publications.some(p => p.methods.includes(filters.method))) return false;
      if (filters.funding && !professor.fundingEvidence?.activeProjectCount && !professor.awardRecords?.some(s=>s.awards.length)) return false;

      if (sourceFilter === 'discovery' && professor.profileOrigin !== 'discovery') {
        return false;
      }

      if (sourceFilter === 'manual' && professor.profileOrigin !== 'user') {
        return false;
      }

      if (confidenceFilter === 'high' && match.evidenceConfidenceScore < 75) {
        return false;
      }

      if (confidenceFilter === 'moderate' && (match.evidenceConfidenceScore < 55 || match.evidenceConfidenceScore >= 75)) {
        return false;
      }

      if (confidenceFilter === 'review' && match.evidenceConfidenceScore >= 55) {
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
        ...(activeTab === 'shortlist' ? [professor.application?.tags, professor.application?.notes, professor.application?.contacts,
          professor.application?.next, professor.application?.papers.map(p => p.title).join(' ')] : []),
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
          return Number(!!leftProfessor.retainedFromPreviousSearch) - Number(!!rightProfessor.retainedFromPreviousSearch) || Number(right.subscores.topic>=55)-Number(left.subscores.topic>=55)
            || Number(doctoral(rightProfessor))-Number(doctoral(leftProfessor)) || right.overallScore - left.overallScore;
      }
    });
  }, [doctoralOnly,stage, reading, filters, activeTab, confidenceFilter, deferredSearch, matches, professorMap, shortlistedIds, sortMode, sourceFilter]);

  // Fragment IDs resolve only against the local workspace. Never fetch a profile from a URL.
  useEffect(() => {
    const sync = () => {
      const found = professors.find(p => location.hash === '#researcher/' + encodeURIComponent(p.id));
      if (found) setActiveProfessorId(found.id);
      setDetailDialogOpen(Boolean(found));
    };
    sync();
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, [professors]);

  const closeProfile = () => {
    if (location.hash.startsWith('#researcher/')) history.replaceState(history.state, '', location.pathname + location.search);
    setDetailDialogOpen(false);
  };
  const detailMatch = matches.find(match => match.professorId === activeProfessorId);
  const detailProfessor = detailMatch ? professorMap.get(detailMatch.professorId) ?? null : null;
  const comparedProfessors = comparisonIds
    .map((professorId) => professorMap.get(professorId))
    .filter((professor): professor is Professor => Boolean(professor));

  const comparing = activeTab === 'compare' && comparedProfessors.length >= 2;
  useEffect(() => { if (comparing) recordUsage('compared'); }, [comparing]);

  const handleDeleteProfessor = (professorId: string) => {
    if (professorMap.get(professorId)?.application && !window.confirm('Delete this researcher, application data and reading list?')) return;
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
    if (comparisonIds.length < MAX_COMPARISON_SIZE && !comparisonIdSet.has(addedProfessor.id)) {
      onSetComparisonIds([...comparisonIds, addedProfessor.id]);
    }
    returnToDiscovery();
    setActiveProfessorId(addedProfessor.id);
    toast.success(`Added ${addedProfessor.fullName} to your ranking pool.`);
  };

  useEffect(()=>{
    if (!detailDialogOpen) return;
    dossierHeading.current?.focus();
    const escape=(event:KeyboardEvent)=>{if(event.key==='Escape') closeProfile()};
    window.addEventListener('keydown',escape);
    return ()=>{window.removeEventListener('keydown',escape);
      requestAnimationFrame(()=>{
        if (trigger.current) document.getElementById(trigger.current)?.focus();
      })};
  },[detailDialogOpen]);
  if (detailDialogOpen && detailProfessor && detailMatch) return (
    <main className="mf-shell h-dvh overflow-auto bg-background [overflow-wrap:anywhere]" aria-label={detailProfessor.fullName+' researcher profile'}>
      <header className="bg-[#123c37] text-white"><div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4">
        <button className="text-xl font-semibold" onClick={closeProfile}>MentorFit</button>
        <span className="text-sm">Researcher profile</span>
      </div></header>
      <div className="mx-auto max-w-6xl px-3 py-4 sm:px-6">
        <h1 className="sr-only" ref={dossierHeading} tabIndex={-1}>{detailProfessor.fullName} evidence dossier</h1>
            <div key={detailProfessor.id} className="min-w-0"><ResearcherDetailPanel profile={studentProfile} onReturn={closeProfile}
              onUpdate={changes => updateProfessor(detailProfessor.id, changes)}
              professor={detailProfessor}
              match={detailMatch}
              isShortlisted={shortlistedIds.has(detailProfessor.id)}
              isCompared={comparisonIdSet.has(detailProfessor.id)}
              canToggleShortlist={shortlistIds.length < getShortlistLimit(authUser) || shortlistedIds.has(detailProfessor.id)}
              canToggleComparison={comparisonIds.length < MAX_COMPARISON_SIZE || comparisonIdSet.has(detailProfessor.id)}
              onToggleShortlist={() => onToggleShortlist(detailProfessor.id)}
              onToggleComparison={() => onToggleComparison(detailProfessor.id)}
              onDownloadReport={() => onDownloadReport(detailProfessor, detailMatch)}
            /></div>
      </div>
    </main>
  );

  return (
    <div className="mf-shell flex h-dvh flex-col overflow-hidden bg-background">
      <a className="sr-only focus:not-sr-only focus:p-2" href="#workspace-content">Skip to workspace</a>
      <header className="shrink-0 bg-[#123c37] text-white [&_nav_button]:text-white [&_svg]:text-current">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-3 py-2 sm:px-6">
          <div className="mr-auto flex items-center gap-2 font-serif text-xl font-semibold md:mr-4"><GraduationCap className="text-accent" />MentorFit</div>
          <nav aria-label="Workspace" className="order-last flex flex-wrap w-full justify-between gap-1 md:order-none md:mr-auto md:w-auto">
            <WorkspaceTab label="Discover" count={matches.length} active={activeTab === 'ranked'} onClick={() => setActiveTab('ranked')} />
            <WorkspaceTab label="Saved" count={shortlistIds.length} active={activeTab === 'shortlist'} onClick={() => { clearFilters(); setActiveTab('shortlist'); }} />
            <WorkspaceTab label="Compare" count={comparisonIds.length} active={activeTab === 'compare'} onClick={() => setActiveTab('compare')} />
          </nav>
          <Button variant="ghost" onClick={() => setBriefOpen(true)} className="hidden lg:inline-flex">My research profile</Button>
          <Button variant="outline" onClick={() => setManualDialogOpen(true)} className="text-xs text-foreground">Evaluate professor</Button>
          <Button variant="ghost" size="icon" aria-label="Workspace menu" onClick={() => setMobileMenuOpen(true)}><Menu /></Button>
        </div>
      </header>
      <main id="workspace-content" tabIndex={-1} key={activeTab} className="mf-scrollbar min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-6 sm:py-6">
          <div className="mx-auto max-w-5xl">
            <AnimatePresence mode="wait">
              {activeTab === 'compare' ? (
                <motion.div key="compare" initial={false}>
                  <Button variant="outline" className="mb-4" onClick={returnToDiscovery}>Return to discovery</Button>
                  <ComparisonView onRemove={onToggleComparison}
                    profile={studentProfile}
                    professors={professors.filter((professor) => comparisonIdSet.has(professor.id))}
                    matches={matches.filter((match) => comparisonIdSet.has(match.professorId))}
                  />
                </motion.div>
              ) : (
                <motion.div key={activeTab} initial={false} className="space-y-3">
                  <section className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h1 className="text-2xl tracking-tight sm:text-4xl">{activeTab === 'shortlist' ? 'Saved advisors' : 'Find your future advisor.'}</h1>
                      <div className="flex items-center gap-1 text-xs">
                        <Button variant="ghost" onClick={onEditProfile} disabled={isDiscoveringRecommendations}>Edit profile</Button>
                        <Button variant="outline" onClick={() => onRefreshRecommendations()} disabled={isDiscoveringRecommendations}>
                          <RefreshCw className={isDiscoveringRecommendations ? 'animate-spin' : ''} />
                          {isDiscoveringRecommendations ? 'Searching' : 'Refresh search'}
                        </Button>
                      </div>
                    </div>
                    {activeTab==='ranked' && <>
                      <div className="rounded-2xl border bg-card px-5 py-3">
                        <button className="w-full text-left text-lg font-medium [overflow-wrap:anywhere]" onClick={onEditProfile}>{studentProfile.researchInterests}</button>
                        <div className="my-2 flex flex-wrap gap-2 text-xs">
                          {[studentProfile.primaryTopic,...(studentProfile.preferredCountries ?? []).map(code=>getCountryLabel(code)),[studentProfile.entryTerm,studentProfile.entryYear].filter(Boolean).join(' '),...studentProfile.methods].filter(Boolean).map((v,i)=><span key={i} className="rounded-full bg-muted px-3 py-1">{v}</span>)}
                          <button aria-pressed={doctoralOnly} className="rounded-full border px-3 py-1 aria-pressed:bg-accent aria-pressed:text-accent-foreground" onClick={()=>setDoctoralOnly(!doctoralOnly)}>Doctoral faculty only</button>
                        </div>
                        <ResearchProfiles profile={studentProfile} storageKey={profileKey} disabled={isDiscoveringRecommendations} onRun={onRunProfile}/>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className="text-xl font-semibold">Ranked researchers</h2>
                        {facultyIndex && <FacultyDirectory brazilIndex={brazilIndex} onAdvisor={async(person,action)=>{
                          const {professor:p}=await ingestProfessorUrl(person.source,studentProfile,undefined,person);
                          const pool=mergeProfessorPool(professors.filter(old=>old.id!==p.id),{...professors.find(old=>old.id===p.id),...p});
                          const record=pool.find(item=>item.id===p.id) ?? pool.find(item=>item.identityResolution?.identifiers.openAlexId && item.identityResolution.identifiers.openAlexId===p.identityResolution?.identifiers.openAlexId);
                          if (!record) throw Error('Ambiguous identity');
                          setProfessors(pool);
                          if(action==='Save' && !shortlistedIds.has(record.id)) onToggleShortlist(record.id);
                          if(action==='Compare' && !comparisonIdSet.has(record.id)) onToggleComparison(record.id);
                          location.hash='researcher/'+encodeURIComponent(record.id);
                        }}/>}
                      </div>
                      {!isDiscoveringRecommendations && rankedMatches.length>0 && !rankedMatches.some(m=>m.fitScore>=75 && m.subscores.topic>=75) &&
                        <p className="text-sm text-muted-foreground">No strong topic matches in this sample. Review the leads below or expand discovery.</p>}
                    </>}
                    {activeTab === 'ranked' && discoveryMeta?.queryCount !== undefined && (
                      <div className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
                        <span>Limited sample · {discoveryMeta.queryCount} searches · {discoveryMeta.poolSize} candidates found</span>
                        <button className="min-h-11 font-semibold text-accent" disabled={isDiscoveringRecommendations}
                          onClick={() => onRefreshRecommendations(!discoveryMeta.expanded)}>
                          {discoveryMeta.expanded ? 'Return to initial sample' : 'Expand discovery · keep results'}
                        </button>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
                      <span aria-live="polite">{rankedMatches.length} shown · {activeTab === 'shortlist' ? 'Compare up to ' + MAX_COMPARISON_SIZE : (discoveryMeta?.candidateCount ?? professors.length) + ' considered'}</span>
                      <button className="font-semibold text-accent underline-offset-4 hover:underline" onClick={() => setBriefOpen(true)}>Sources &amp; limits</button>
                      <span className="ml-auto">{isSyncingWorkspace ? 'Syncing' : <><span>{shortlistIds.length}/{getShortlistLimit(authUser)}</span> saved</>}</span>
                    </div>
                  </section>
                  {activeTab === 'shortlist' && <>
                    <h2 className="font-serif text-xl">Applications &amp; reading</h2>
                    <SavedTools records={professors.filter(p => shortlistedIds.has(p.id))} stage={stage} onStage={setStage} reading={reading} onReading={setReading}/>
                    <button className="text-xs font-medium text-accent underline" onClick={() => download('mentorfit-workspace.json',
                      JSON.stringify({ version: 1, studentProfile, professors, shortlistIds, comparisonIds, discoveryMeta }, null, 2))}>Download full workspace JSON</button>
                  </>}
                  <ResultsToolbar
                    professors={professors} filters={filters} onFilters={setFilters} onClear={clearFilters}
                    search={search}
                    sourceFilter={sourceFilter}
                    confidenceFilter={confidenceFilter}
                    sortMode={sortMode}
                    onSearchChange={setSearch}
                    onSourceFilterChange={setSourceFilter}
                    onConfidenceFilterChange={setConfidenceFilter}
                    onSortModeChange={setSortMode}
                  />

                  {isDiscoveringRecommendations && matches.length > 0 && <p role="status">Searching public records. Previous results remain available.</p>}
                  {discoveryState === 'empty' && matches.length > 0 && <p role="status">No new matches. Showing saved, compared or manually added profiles.</p>}
                  {hasFilters && <Button variant="outline" onClick={clearFilters}>Clear filters</Button>}
                  {activeTab === 'shortlist' && !rankedMatches.length && (
                    <Button variant="outline" onClick={returnToDiscovery}>Return to discovery</Button>
                  )}
                  <div className="grid min-w-0 gap-6">
                    <div className="space-y-4">
                      {activeTab !== 'shortlist' && !isDiscoveringRecommendations && (discoveryState === 'error' || discoveryState === 'partial') && (
                        <section role="status" className="rounded-2xl border border-border bg-card p-5">
                          <h3 className="font-semibold">{discoveryState === 'error' ? 'Researcher search is unavailable' : 'Some research sources didn’t load'}</h3>
                          <p className="mt-1 text-sm text-muted-foreground">
                            {discoveryState === 'error' ? 'Your profile and saved researchers are still here. Try again in a moment.' : 'Any available results are shown below. Try again to check for more.'}
                          </p>
                          <Button className="mt-3" onClick={() => onRefreshRecommendations()}>Try search again</Button>
                        </section>
                      )}
                      {rankedMatches.length === 0 ? (
                        (activeTab === 'shortlist' || isDiscoveringRecommendations || !['error','partial'].includes(discoveryState)) && (
                        <EmptyState
                          isDiscoveringRecommendations={isDiscoveringRecommendations}
                          isShortlistView={activeTab === 'shortlist'}
                          hasCompletedSearch={discoveryState === 'empty'}
                          onEditProfile={onEditProfile}
                          hasFilters={hasFilters}
                        />)
                      ) : (
                        rankedMatches.map((match, index) => {
                          const professor = professorMap.get(match.professorId);
                          if (!professor) {
                            return null;
                          }

                          return (
                            <div key={professor.id} className="min-w-0 space-y-2">
                              {activeTab === 'shortlist' && <ApplicationEditor professor={professor} profile={studentProfile}
                                reading={reading} onChange={value => updateProfessor(professor.id, { application: value })} />}
                              {!(activeTab === 'shortlist' && reading) && <ProfessorCard
                                profile={studentProfile}
                                professor={professor}
                                match={match}
                                rank={index + 1}
                                isCompared={comparisonIdSet.has(professor.id)}
                                isShortlisted={shortlistedIds.has(professor.id)}
                                onOpenDetails={() => {
                                  trigger.current='view-'+professor.id;
                                  setActiveProfessorId(professor.id);
                                  location.hash = 'researcher/' + encodeURIComponent(professor.id);
                                  setDetailDialogOpen(true);
                                }}
                                onToggleComparison={() => onToggleComparison(professor.id)}
                                onToggleShortlist={() => onToggleShortlist(professor.id)}
                                onDelete={(event) => {
                                  event.stopPropagation();
                                  handleDeleteProfessor(professor.id);
                                }}
                              />}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
      </main>

      {activeTab !== 'compare' && <ComparisonTray professors={comparedProfessors} limit={MAX_COMPARISON_SIZE}
        onRemove={onToggleComparison} onCompare={() => setActiveTab('compare')} onClear={() => onSetComparisonIds([])} />}
      <Dialog open={briefOpen} onOpenChange={setBriefOpen}>
        <DialogContent className="max-h-[90dvh] grid-cols-1 overflow-auto sm:max-w-2xl">
          <DialogTitle>My research profile</DialogTitle>
          <p>PhD · {[studentProfile.entryTerm, studentProfile.entryYear].filter(Boolean).join(' ') || 'Entry date undecided'}</p>
          <Button onClick={() => { setBriefOpen(false); onEditProfile(); }} disabled={isDiscoveringRecommendations}>Revise profile</Button>
          <DialogDescription>These results cover a limited pool. Revise your profile to search a different topic or region. Filtering only changes what you see here.</DialogDescription>
          <p>Research fit measures alignment with your priorities. Evidence confidence reflects record coverage and identity checks. Neither measures admission chances or mentoring quality.</p>
          <p>Fit and evidence are high at 75 or above and moderate at 55–74. Below 55, fit is limited and evidence needs review. Unknown indicates insufficient data.</p>
          <ProfileSummaryHeader studentProfile={studentProfile} professors={professors} shortlistCount={shortlistIds.length}
            shortlistLimit={getShortlistLimit(authUser)} discoveryMeta={discoveryMeta} />
        </DialogContent>
      </Dialog>
      <ManualProfessorDialog
        professors={professors}
        open={manualDialogOpen}
        studentProfile={studentProfile}
        onClose={() => setManualDialogOpen(false)}
        onAddProfessor={handleManualProfessorAdd}
      />

      <Dialog open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
        <DialogContent className="max-h-[90dvh] overflow-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Workspace menu</DialogTitle>
            <DialogDescription>Manage your profile, discovery pool, account, and service settings.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <div className="flex items-center justify-between">Appearance <ThemeToggle /></div>
            <MobileMenuAction label="My research profile" icon={<Settings className="size-4" />} onClick={() => { setMobileMenuOpen(false); onEditProfile(); }} disabled={isDiscoveringRecommendations} />
            <MobileMenuAction label="Refresh researcher pool" icon={isDiscoveringRecommendations ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />} onClick={() => { setMobileMenuOpen(false); onRefreshRecommendations(); }} disabled={isDiscoveringRecommendations} />
            <UsageControls />
            <MobileMenuAction label="Service status" icon={<Activity className="size-4" />} onClick={() => { setMobileMenuOpen(false); onOpenBuildStatus(); }} />
            <MobileMenuAction label={authUser?.plan === 'pro' ? 'Current plan' : 'Plans and pricing'} icon={<Sparkles className="size-4" />} onClick={() => { setMobileMenuOpen(false); onOpenPricing(); }} />
            {!accountsEnabled ? null : authUser ? (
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
            <DialogDescription>This removes your research profile, researcher pool, shortlist, applications, reading lists, local usage statistics and comparison selection from this browser{authUser ? ' and your synced account' : ''}. This action cannot be undone.</DialogDescription>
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

  if (!selectedCount) return null;
  return (
    <section aria-label="Comparison selection" className="shrink-0 border-t border-border bg-card px-3 py-2 shadow-sm">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold" aria-live="polite">{selectedCount}/{limit} selected</span>
        <div className="order-last flex flex-wrap w-full gap-1 overflow-x-auto md:order-none md:w-auto md:min-w-0 md:flex-1">
          {professors.map(p => <button key={p.id} onClick={() => onRemove(p.id)} aria-label={`Remove ${p.fullName} from comparison`}
            className="flex shrink-0 items-center gap-1 rounded-lg bg-muted px-2 py-1.5 text-xs">
            <span className="max-w-32 truncate">{p.fullName}</span><X className="size-3" />
          </button>)}
        </div>
        <Button variant="ghost" onClick={onClear}>Clear</Button>
        <Button disabled={!ready} onClick={onCompare} className="text-xs">{ready ? `Compare ${selectedCount} researchers` : 'Select one more'}</Button>
      </div>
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
      aria-current={active ? 'page' : undefined}
      className={`inline-flex items-center gap-1 rounded-lg px-2 py-2 text-xs sm:px-3 sm:text-sm font-semibold transition ${
        active ? 'bg-white/20' : 'hover:bg-white/10'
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
      {isDiscoveringRecommendations && <div aria-hidden="true" className="mx-auto mb-4 h-2 w-48 animate-pulse rounded bg-secondary" />}
      <h3 role={isDiscoveringRecommendations ? 'status' : undefined} className="mb-1 text-lg font-bold">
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
          ? 'Checking public research records. You can evaluate a known professor while you wait.'
          : isShortlistView
            ? 'Choose Save on a researcher to return to them here.'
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
