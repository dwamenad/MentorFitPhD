import {TopicSupervisors} from './TopicSupervisors';
import { memorial } from '@/lib/appointments';
import { AdmissionsExamples } from './dashboard/AdmissionsEvidence';
import { resultGroup } from '@/lib/relevance';
import { getCountryLabel } from '@/lib/countries';
import { doctoral } from '@/lib/relevance';


import { SearchOptions } from './FacultyDirectory';
import { DiscoverySearch } from './DiscoverySearch';
import { MyProfile, type ProfileDraft } from './MyProfile';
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
import { ResultsToolbar, type SortMode, type SourceFilter } from './dashboard/ResultsToolbar';



export function Dashboard({
  onAdvisor, facultyIndex, brazilIndex, profileKey,onRunProfile,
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
  onResetWorkspace,
  accountsEnabled,
  onOpenAuth,
  onOpenPricing,
  onOpenBuildStatus,
  onSignOut,
  onDownloadReport,
}: {
  onAdvisor: import('./FacultyDirectory').AdvisorAction;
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
  onResetWorkspace: () => void;
  accountsEnabled: boolean;
  onOpenAuth: () => void;
  onOpenPricing: () => void;
  onOpenBuildStatus: () => void;
  onSignOut: () => void;
  onDownloadReport: (professor: Professor, match: MatchResult) => void;
}) {
  const [includeWeak,setIncludeWeak]=useState(false);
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
  const [activeTab, setActiveTab] = useState<'ranked' | 'shortlist' | 'compare' | 'profile'>('ranked');
  const onEditProfile=()=>setActiveTab('profile');
  const [profileDraft, setProfileDraft] = useState<ProfileDraft>();
  // A shortlist query may contain private notes. Never reuse it in directory requests.
  const [discoveryQuery, setDiscoveryQuery] = useState('');
  const [savedQuery, setSavedQuery] = useState('');
  const search = activeTab === 'shortlist' ? savedQuery : discoveryQuery;
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [sortMode, setSortMode] = useState<SortMode>('overall');
  const [manualDialogOpen, setManualDialogOpen] = useState(false);
  const [activeProfessorId, setActiveProfessorId] = useState<string | null>(null);
  const trigger=useRef<string | null>(null);
  const [doctoralOnly,setDoctoralOnly]=useState(false);
  const dossierHeading = useRef<HTMLHeadingElement>(null);
  const [detailDialogOpen, setDetailDialogOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const hasFilters = Boolean(doctoralOnly || (activeTab === 'shortlist' && (stage || reading)) || Object.values(filters).some(Boolean) || search || sourceFilter !== 'all');
  const clearFilters = () => {
    setIncludeWeak(false); setDoctoralOnly(false); setStage(''); setReading(false);
    setFilters({ alignment: '', country: '', method: '', department: '', funding: '' });
    setSavedQuery('');
    setDiscoveryQuery('');
    setSourceFilter('all');
  };
  const returnToDiscovery = () => {
    clearFilters();
    setActiveTab('ranked');
  };

  useEffect(()=>setIncludeWeak(false),[studentProfile.researchInterests,studentProfile.primaryTopic]);
  const deferredSearch = useDeferredValue(search.trim().toLowerCase());
  const shortlistedIds = new Set(shortlistIds);
  const comparisonIdSet = new Set(comparisonIds);
  const professorMap = useMemo(
    () => new Map(professors.map((professor) => [professor.id, professor])),
    [professors],
  );

  const hasHiddenLeads=matches.some(m=>{
    const p=professorMap.get(m.professorId);
    return p && !memorial(p) && resultGroup(m,p)===2 && m.assessment?.geography!=='Outside selected region';
  });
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
      if (activeTab==='ranked' && memorial(professor)) return false;
      if (activeTab==='ranked' && !includeWeak && resultGroup(match,professor)===2) return false;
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

      if (activeTab==='ranked') {
        const difference=resultGroup(left,leftProfessor)-resultGroup(right,rightProfessor);
        if (difference) return difference;
      }
      switch (sortMode) {
        case 'topic':
          return right.subscores.topic - left.subscores.topic;
        case 'methods':
          return right.subscores.methods - left.subscores.methods;
        case 'name':
          return leftProfessor.fullName.localeCompare(rightProfessor.fullName);
        case 'overall':
        default:
          return Number(!!leftProfessor.retainedFromPreviousSearch) - Number(!!rightProfessor.retainedFromPreviousSearch) || Number(right.subscores.topic>=55)-Number(left.subscores.topic>=55)
            || Number(doctoral(rightProfessor))-Number(doctoral(leftProfessor)) || right.overallScore - left.overallScore;
      }
    });
  }, [includeWeak,doctoralOnly,stage, reading, filters, activeTab, deferredSearch, matches, professorMap, shortlistedIds, sortMode, sourceFilter]);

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
    toast.success(`Added ${addedProfessor.fullName} to Discover.`);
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
        <button className="font-serif text-xl font-semibold" onClick={closeProfile}>MentorFit</button>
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
          <nav aria-label="Workspace" className="order-last flex w-full justify-between gap-0 md:order-none md:mr-auto md:w-auto">
            <WorkspaceTab label="Discover" count={matches.filter(m=>{
              const p=professorMap.get(m.professorId);
              return p && !memorial(p) && resultGroup(m,p)!==2 && m.assessment?.geography!=='Outside selected region';
            }).length} active={activeTab === 'ranked'} onClick={returnToDiscovery} />
            <WorkspaceTab label="Shortlist" count={shortlistIds.length} active={activeTab === 'shortlist'} onClick={() => { clearFilters(); setActiveTab('shortlist'); }} />
            <WorkspaceTab label="Compare" count={comparisonIds.length} active={activeTab === 'compare'} onClick={() => setActiveTab('compare')} />
            <button className="min-h-10 rounded-lg px-1 text-xs font-semibold aria-[current=page]:bg-white/20 sm:px-3 sm:text-sm" aria-current={activeTab==='profile'?'page':undefined} disabled={isDiscoveringRecommendations} onClick={onEditProfile}>My Profile</button>
          </nav>
          <Button variant="ghost" size="icon" aria-label="Workspace menu" onClick={() => setMobileMenuOpen(true)}><Menu /></Button>
        </div>
      </header>
      <main id="workspace-content" tabIndex={-1} key={activeTab} className="mf-scrollbar min-h-0 flex-1 overflow-y-auto [overflow-wrap:anywhere] px-3 py-4 sm:px-6 sm:py-6">
          <div className="mx-auto max-w-5xl">
            <AnimatePresence mode="wait">
              {activeTab==='profile' ? <MyProfile key="profile" profile={studentProfile} storageKey={profileKey}
                edits={profileDraft} onEdit={setProfileDraft}
                onCancel={()=>{setProfileDraft(undefined);returnToDiscovery()}}
                onSave={p=>{setProfileDraft(undefined);returnToDiscovery();onRunProfile(p)}}/> : activeTab === 'compare' ? (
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
                    <div className="flex items-center justify-between gap-2">
                      <h1 className="font-serif text-2xl font-semibold sm:text-3xl">{activeTab==='shortlist'?'Shortlist':'Discover'}</h1>
                      <div className="flex items-center gap-3 text-xs text-muted-foreground">
                        <span title="Shortlist capacity" className="whitespace-nowrap"><span>{shortlistIds.length}/{getShortlistLimit(authUser)}</span> <span className="hidden sm:inline">saved</span></span>
                        <button className="min-h-10 text-accent hover:underline" onClick={()=>setBriefOpen(true)}>Help &amp; sources</button>
                      </div>
                    </div>
                    {activeTab==='ranked' && <>
                      <DiscoverySearch value={search} setValue={setDiscoveryQuery} disabled={isDiscoveringRecommendations}
                        country={studentProfile.preferredCountries.length===1?studentProfile.preferredCountries[0]:''}
                        onAdvisor={facultyIndex?onAdvisor:undefined} onTopic={term=>{
                          if(!term){onEditProfile();return}
                          clearFilters();
                          onRunProfile({...studentProfile,researchInterests:term,primaryTopic:undefined,interestTags:[],browseOnly:false});
                        }}/>
                      <div className="relative flex flex-wrap items-center gap-x-3 pr-10 text-sm">
                        <button className="line-clamp-2 max-w-full text-left font-semibold text-accent underline-offset-4 hover:underline" onClick={onEditProfile}>
                          {studentProfile.researchInterests || 'Add your research interests'}
                        </button>
                        <span className="text-xs text-muted-foreground">{[studentProfile.primaryTopic,...studentProfile.preferredCountries,[studentProfile.entryTerm,studentProfile.entryYear].filter(Boolean).join(' '),...studentProfile.methods].filter(Boolean).join(' · ')}</span>
                        {!studentProfile.browseOnly && <button aria-label="Refresh search" title="Refresh search" className="absolute right-0 grid size-10 place-items-center" onClick={()=>onRefreshRecommendations(!!discoveryMeta?.expanded)} disabled={isDiscoveringRecommendations}><RefreshCw className={isDiscoveringRecommendations?'size-4 animate-spin':'size-4'}/></button>}
                      </div>
                    </>}
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm sm:gap-x-3">
                      <ResultsToolbar hideInput={activeTab==='ranked'}
                    professors={professors} filters={filters} onFilters={setFilters} onClear={clearFilters}
                    search={search}
                    sourceFilter={sourceFilter}
                    sortMode={sortMode}
                    onSearchChange={setSavedQuery}
                    onSourceFilterChange={setSourceFilter}
                    onSortModeChange={setSortMode}
                  />
                      {activeTab==='ranked' && <>
                        <button aria-pressed={doctoralOnly} className="min-h-10 rounded-lg border px-2 text-xs font-semibold aria-pressed:bg-accent aria-pressed:text-accent-foreground" onClick={()=>setDoctoralOnly(!doctoralOnly)}>Doctoral faculty only</button>
                        <button className="min-h-10 text-xs font-semibold text-accent" onClick={()=>setManualDialogOpen(true)}>Evaluate<span className="sr-only sm:not-sr-only"> professor</span></button>
                      </>}
                    </div>
                    {activeTab==='ranked' && <div className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
                      <span aria-live="polite">{rankedMatches.length} shown</span>
                      {discoveryMeta?.queryCount!==undefined && !discoveryMeta.expanded &&
                        <button className="min-h-10 font-semibold text-accent" disabled={isDiscoveringRecommendations} onClick={()=>onRefreshRecommendations(true)}>Expand discovery<span className="sr-only sm:not-sr-only"> · keep results</span></button>}
                      {facultyIndex && doctoralOnly && !rankedMatches.length && !isDiscoveringRecommendations &&
                        <p className="w-full">No publication results match this filter.</p>}
                      {hasHiddenLeads && <label className="flex min-h-10 items-center gap-2"><input type="checkbox" checked={includeWeak} onChange={e=>setIncludeWeak(e.target.checked)}/>Include weak matches<span className="sr-only sm:not-sr-only"> and older affiliations</span></label>}
                      {facultyIndex && <SearchOptions preferredCountry={studentProfile.preferredCountries.length===1 ? studentProfile.preferredCountries[0] : undefined} brazilIndex={brazilIndex} onAdvisor={onAdvisor}/>}
                    </div>}
                  </section>
                  {activeTab==='ranked' && facultyIndex && !studentProfile.browseOnly &&
                    <TopicSupervisors profile={studentProfile} expanded={doctoralOnly} onAdvisor={onAdvisor}/>}
                  {activeTab === 'shortlist' && <details className="rounded-xl border bg-card px-3 text-sm open:pb-3">
                    <summary className="cursor-pointer py-2 font-semibold text-accent">Reading list, application filters and exports</summary>
                    <SavedTools records={professors.filter(p => shortlistedIds.has(p.id))} stage={stage} onStage={setStage} reading={reading} onReading={setReading}/>
                    <button className="min-h-10 text-xs font-medium text-accent underline" onClick={() => download('mentorfit-workspace.json',
                      JSON.stringify({ version: 1, studentProfile, professors, shortlistIds, comparisonIds, discoveryMeta }, null, 2))}>Download full workspace JSON</button>
                  </details>}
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
                          <Button className="mt-3" onClick={() => onRefreshRecommendations(!!discoveryMeta?.expanded)}>Try search again</Button>
                        </section>
                      )}
                      {!rankedMatches.length && !isDiscoveringRecommendations && activeTab==='ranked' && !hasFilters && !includeWeak && hasHiddenLeads ?
                        <p role="status">No recent direct matches in this sample. Broaden your topic or include older work.</p> :
                        rankedMatches.length === 0 ? (
                        (activeTab === 'shortlist' || isDiscoveringRecommendations || !['error','partial'].includes(discoveryState)) && (
                        <EmptyState
                          isDiscoveringRecommendations={activeTab === 'ranked' && isDiscoveringRecommendations}
                          filteredSaved={activeTab === 'shortlist' && shortlistIds.length > 0}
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
                              {activeTab==='ranked' && (index===0 || resultGroup(match,professor)!==resultGroup(rankedMatches[index-1],professorMap.get(rankedMatches[index-1].professorId)!)) &&
                                <h2 className="pt-2 text-xl font-semibold">{['Recommended researchers',studentProfile.browseOnly?'Selected researchers':'Potential matches','Weak matches or older affiliations'][resultGroup(match,professor)]}</h2>}
                              {!(activeTab === 'shortlist' && reading) && <ProfessorCard
                                profile={studentProfile}
                                professor={professor}
                                match={match}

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
                              {activeTab === 'shortlist' && <ApplicationEditor professor={professor} profile={studentProfile}
                                reading={reading} onChange={value => updateProfessor(professor.id, { application: value })} />}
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

      {activeTab !== 'profile' && activeTab !== 'compare' && <ComparisonTray professors={comparedProfessors} limit={MAX_COMPARISON_SIZE}
        onRemove={onToggleComparison} onCompare={() => setActiveTab('compare')} onClear={() => onSetComparisonIds([])} />}
      <Dialog open={briefOpen} onOpenChange={setBriefOpen}>
        <DialogContent className="max-h-[90dvh] grid-cols-1 overflow-auto sm:max-w-2xl">
          <DialogTitle>Help and sources</DialogTitle>
          <DialogDescription>Recommendations require a current institutional listing and repeated recent research on your topic. Potential matches have limited evidence. Confirm supervision and openings separately.</DialogDescription>

          <AdmissionsExamples />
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
            <MobileMenuAction label="Refresh researcher pool" icon={isDiscoveringRecommendations ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />} onClick={() => { setMobileMenuOpen(false); onRefreshRecommendations(!!discoveryMeta?.expanded); }} disabled={isDiscoveringRecommendations} />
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
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-1 sm:gap-2">
        <span className="text-xs font-semibold" aria-live="polite">{selectedCount}/{limit} selected</span>
        <div className="order-last flex w-full gap-1 overflow-x-auto md:order-none md:w-auto md:min-w-0 md:flex-1">
          {professors.map(p => <button key={p.id} onClick={() => onRemove(p.id)} aria-label={`Remove ${p.fullName} from comparison`}
            className="flex shrink-0 items-center gap-1 rounded-lg bg-muted px-2 py-1.5 text-xs">
            <span className="max-w-32 truncate">{p.fullName}</span><X className="size-3" />
          </button>)}
        </div>
        <Button variant="ghost" className="px-1 text-xs sm:px-3" onClick={onClear}>Clear</Button>
        <Button disabled={!ready} onClick={onCompare} className="px-2 text-xs sm:px-3">{ready ? `Compare ${selectedCount} researchers` : 'Select one more'}</Button>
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
      className={`inline-flex items-center gap-1 rounded-lg px-1 py-2 text-xs sm:px-3 sm:text-sm font-semibold transition ${
        active ? 'bg-white/20' : 'hover:bg-white/10'
      }`}
    >
      {label}
      <span className={`sr-only sm:not-sr-only sm:inline-block rounded-md sm:px-1.5 py-0.5 text-[11px] ${active ? 'bg-black/15' : 'bg-white/[0.07]'}`}>{count}</span>
    </button>
  );
}

function EmptyState({
  isDiscoveringRecommendations,
  isShortlistView,
  filteredSaved,
  hasCompletedSearch,
  onEditProfile,
  hasFilters,
}: {
  isDiscoveringRecommendations: boolean;
  isShortlistView: boolean;
  filteredSaved: boolean;
  hasCompletedSearch: boolean;
  onEditProfile: () => void;
  hasFilters: boolean;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-border bg-card/40 px-4 py-10 sm:py-16 text-center">
      <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full border border-white/10 bg-white/[0.04]">
        {isDiscoveringRecommendations ? <Loader2 className="size-6 animate-spin text-muted-foreground" /> : <Users className="size-6 text-muted-foreground" />}
      </div>
      {isDiscoveringRecommendations && <div aria-hidden="true" className="mx-auto mb-4 h-2 w-48 animate-pulse rounded bg-secondary" />}
      <h3 role={isDiscoveringRecommendations ? 'status' : undefined} className="mb-1 text-lg font-bold">
        {isDiscoveringRecommendations
          ? 'Building the researcher pool'
          : filteredSaved ? 'No saved advisors match these filters'
          : isShortlistView
            ? 'No one is in your shortlist yet'
            : hasFilters
              ? 'No researchers match the current filters'
              : hasCompletedSearch ? 'No researchers matched this search' : 'No researchers available'}
      </h3>
      <p className="mx-auto max-w-sm text-sm text-muted-foreground">
        {isDiscoveringRecommendations
          ? 'Checking public research records. You can evaluate a known professor while you wait.'
          : filteredSaved ? 'Clear filters to see your saved advisors. To add a paper, open a profile and choose Research.'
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
