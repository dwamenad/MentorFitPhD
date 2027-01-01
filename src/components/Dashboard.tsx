import {flushSync} from 'react-dom';
import { getAdmissionRecord, recruitingStatus } from '@/lib/admissions-evidence';
import {SavedSearches} from './dashboard/SavedSearches';
import { ApplicationOverview } from './dashboard/ApplicationOverview';
import { searchFocus } from '@/lib/search-focus';
import { Brand } from './Brand';
import { useLayoutEffect } from 'react';
import { METHOD_GROUPS } from '@/lib/profile-config';
import { SUPPORTED_COUNTRIES,isSupportedCountryCode } from '@/lib/countries';
import { memorial, verifiedFaculty } from '@/lib/appointments';
import { AdmissionsExamples } from './dashboard/AdmissionsEvidence';
import { resultGroup } from '@/lib/relevance';
import { getCountryLabel } from '@/lib/countries';
import { doctoral } from '@/lib/relevance';


import { indexFilters,matchesIndexFilters,type IndexFilters } from '@/lib/index-filters';
import { DiscoverySearch,type DirectoryControls } from './DiscoverySearch';
import { MyProfile, type ProfileDraft } from './MyProfile';
import { UsageControls } from './UsageControls';
import { recordUsage } from '@/lib/usage';
import { getShortlistLimit, MAX_COMPARISON_SIZE } from '@/lib/workspace';
import { useEffect, useDeferredValue, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Compass, Activity, Bookmark, GitCompareArrows, Loader2, LogOut, Menu, RefreshCw, Settings, Sparkles, UserRound, Users, X } from 'lucide-react';
import { toast } from 'sonner';

import type { AuthUser, DiscoveryMeta, MatchResult, Professor, StudentProfile } from '@/types';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ApplicationEditor, SavedTools } from './dashboard/Applications';
import { application, download } from '@/lib/applications';
import { ComparisonView } from './ComparisonView';
import { ProfessorCard } from './ProfessorCard';
import { ThemeToggle } from './ThemeToggle';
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
  onRefreshRecommendations: (expanded?: boolean, publications?:boolean,page?:number) => void;
  onResetWorkspace: () => void;
  accountsEnabled: boolean;
  onOpenAuth: () => void;
  onOpenPricing: () => void;
  onOpenBuildStatus: () => void;
  onSignOut: () => void;
  onDownloadReport: (professor: Professor, match: MatchResult) => void;
}) {
  const [includeWeak,setIncludeWeak]=useState(false);
  const emptyFilters={ alignment: '', country: '', method: '', department: '', funding: '' };
  const [discoveryFilters,setDiscoveryFilters]=useState(emptyFilters);
  const [savedFilters,setSavedFilters]=useState(emptyFilters);
  const [briefOpen, setBriefOpen] = useState(false);
  const [stage, setStage] = useState('');
  const [reading, setReading] = useState(false);
  const updateProfessor = (id: string, changes: Partial<Professor>) => {
    const previous = professors.find(p => p.id === id)?.application;
    if (changes.application && !previous) recordUsage('applicationCreated');
    if (changes.application?.stage === 'Submitted' && previous?.stage !== 'Submitted') recordUsage('submitted');
    setProfessors(current => current.map(p => p.id === id ? { ...p, ...changes } : p));
  };
  const [activeTab, switchTab] = useState<'ranked' | 'shortlist' | 'compare' | 'profile'>('ranked');
  function setActiveTab(next:typeof activeTab) {
    clearInlineHash();
    scrollPositions.current.set(activeTab,window.scrollY);
    switchTab(next);
  }
  const previousTab=useRef(activeTab);
  useLayoutEffect(()=>{
    if (previousTab.current===activeTab) return;
    previousTab.current=activeTab;
    document.getElementById('workspace-content')?.focus({preventScroll:true});
  },[activeTab]);
  const beforeBrief=useRef<typeof activeTab>('ranked');
  const onEditProfile=()=>{
    if(activeTab==='profile'){setActiveTab(beforeBrief.current);return}
    beforeBrief.current=activeTab;
    setActiveTab('profile');
  };
  const [profileDraft, setProfileDraft] = useState<ProfileDraft>();
  // A shortlist query may contain private notes. Never reuse it in directory requests.
  const activeQuery=studentProfile.directoryQuery || studentProfile.researchInterests;
  const [discoveryQuery, setDiscoveryQuery] = useState(activeQuery);
  useEffect(()=>setDiscoveryQuery(activeQuery),[activeQuery]);
  const [savedQuery, setSavedQuery] = useState('');
  const search = activeTab === 'shortlist' ? savedQuery : '';
  const [discoverySource,setDiscoverySource]=useState<SourceFilter>('all');
  const [savedSource,setSavedSource]=useState<SourceFilter>('all');
  const [filters,setFilters]=activeTab==='shortlist'?[savedFilters,setSavedFilters] as const:[discoveryFilters,setDiscoveryFilters] as const;
  const [sourceFilter,setSourceFilter]=activeTab==='shortlist'?[savedSource,setSavedSource] as const:[discoverySource,setDiscoverySource] as const;
  const [sortMode, setSortMode] = useState<SortMode>('overall');

  const [activeProfessorId, setActiveProfessorId] = useState<string | null>(null);
  const trigger=useRef<string | null>(null);
  const doctoralOnly=!!studentProfile.doctoralOnly;
  const refine=(patch:Partial<StudentProfile>)=>onRunProfile({...studentProfile,...patch});
  const controls=useRef<DirectoryControls>(null);
  const required=indexFilters(studentProfile.indexFilters);
  const indexed=activeTab==='ranked' && !!(studentProfile.directoryQuery || !studentProfile.browseOnly && studentProfile.researchInterests.trim());
  const applyRequired=(filters?:IndexFilters,reset=false)=>{
    if(studentProfile.directoryQuery)controls.current?.apply(filters,reset);
    else refine({indexFilters:filters,...(reset?{doctoralOnly:false,preferredCountries:[]}: {})});
  };
  const resultPage=discoveryMeta?.directoryPage??0;
  const resultPages=discoveryMeta?.resultPages ?? Math.ceil((discoveryMeta?.poolSize??0)/150);
  const focus=searchFocus(studentProfile.primaryTopic || studentProfile.researchInterests);
  function runTopic(term:string){
    if(!term.trim()){onEditProfile();return}
    setDiscoveryFilters(emptyFilters);
    setDiscoverySource('all');
    setIncludeWeak(false);
    setDiscoveryQuery(term);
    refine({researchInterests:term,primaryTopic:undefined,interestTags:[],browseOnly:false});
  }
  const scrollPositions=useRef(new Map<string,number>());
  const [hideSame,setHideSame]=useState(false);
  const [priority,setPriority]=useState('Research fit');
  const [detailDialogOpen, setDetailDialogOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [recruiting,setRecruiting]=useState('');
  const hasFilters = Boolean((activeTab==='ranked' && recruiting) || (indexed && (required || doctoralOnly)) || (activeTab === 'shortlist' && (stage || reading)) || Object.values(filters).some(Boolean) || search || sourceFilter !== 'all');
  const clearFilters = () => {
    if(activeTab==='ranked')setRecruiting('');
    setIncludeWeak(false); if(indexed) applyRequired(undefined,true); setStage(''); setReading(false);
    setFilters({ alignment: '', country: '', method: '', department: '', funding: '' });
    if(activeTab==='shortlist') setSavedQuery('');

    setSourceFilter('all');
  };
  const returnToDiscovery = () => {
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

  const relatedOnly=!!discoveryMeta && discoveryMeta.queryCount===0 && !studentProfile.directoryQuery &&
    professors.some(p=>p.directory?.connection==='field' && !p.retainedFromPreviousSearch) &&
    !professors.some(p=>p.directory?.connection==='topic' && !p.retainedFromPreviousSearch);
  const hasHiddenLeads=!required?.projects && !studentProfile.directoryQuery && matches.some(m=>{
    const p=professorMap.get(m.professorId);
    return p && !(relatedOnly && p.directory?.connection==='field') && !memorial(p) && resultGroup(m,p)===2 && m.assessment?.geography!=='Outside selected region';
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
      if (activeTab==='ranked' && required && (professor.retainedFromPreviousSearch || !matchesIndexFilters(professor,required))) return false;
      if (activeTab==='ranked' && memorial(professor)) return false;
      if (activeTab==='ranked' && studentProfile.directoryQuery) {
        const row=professor.directory;
        const id=row?'roster-'+encodeURIComponent([row.name,row.institution].join('|')):professor.id;
        if (!studentProfile.directoryIds?.includes(id)) return false;
      }
      if (activeTab==='ranked' && !studentProfile.directoryQuery && !required?.projects && !includeWeak && !(relatedOnly && professor.directory?.connection==='field' && !professor.retainedFromPreviousSearch) && resultGroup(match,professor)===2) return false;
      if (activeTab==='ranked' && doctoralOnly && !doctoral(professor)) return false;
      if (activeTab==='ranked' && recruiting && recruitingStatus(getAdmissionRecord(professor),studentProfile)!==recruiting) return false;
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

      if(activeTab==='ranked' && sortMode==='overall' && !studentProfile.directoryQuery){
        // Preserve API order after filtering. Additional sources retain their own sections.
        const rank=(p:Professor)=>p.retainedFromPreviousSearch?Infinity:p.directory?.discoveryRank??Number.MAX_SAFE_INTEGER;
        const delta=rank(leftProfessor)-rank(rightProfessor);
        if(delta)return delta;
      }
      if (activeTab==='ranked' && sortMode==='overall') {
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
            || (activeTab==='ranked' ?
              (rightProfessor.directory?.topicStrength??0)-(leftProfessor.directory?.topicStrength??0) : 0)
            || Number(doctoral(rightProfessor))-Number(doctoral(leftProfessor)) || right.overallScore - left.overallScore;
      }
    });
  }, [recruiting,studentProfile,relatedOnly,includeWeak,doctoralOnly,stage, reading, filters, activeTab, deferredSearch, matches, professorMap, shortlistedIds, sortMode, sourceFilter]);

  const sections=activeTab==='shortlist' ? [{heading:'',description:'',rows:rankedMatches}] : [
    {heading:'University listings',description:'Check identity, supervision and recruiting separately. Similar author names can refer to different people.'},
    {heading:'Publication candidates',description:'Matched through research publications. Current appointments are unverified.'},
    {heading:'OpenAlex authors',description:'Reported affiliations only. No papers indexed for these authors.'},
    {heading:'Project investigators',description:'Awards identify investigators but do not establish a faculty role.'},
    {heading:'Other profiles',description:'Check the source before relying on this affiliation.'},
  ].map(section=>({...section,rows:[] as MatchResult[]}));
  if(activeTab!=='shortlist')for(const match of rankedMatches){
    const p=professorMap.get(match.professorId)!;
    // Source and identity confidence are independent. A possible byline
    // duplicate keeps its warning without moving the university listing.
    const universitySource=!!p.directory?.discoveryRank && !p.directory.grant;
    const group=universitySource || verifiedFaculty(p)?0:p.directory?.grant?3:p.publications.length?1:p.candidateEvidence?2:4;
    sections[group].rows.push(match);
  }

  const inlineHash=useRef('');
  function clearInlineHash(){
    if(inlineHash.current && location.hash===inlineHash.current)
      history.replaceState(history.state,'',location.pathname+location.search);
    inlineHash.current='';
  }
  // Fragment IDs resolve only against the local workspace. Never fetch a profile from a URL.
  useEffect(() => {
    const sync = () => {
      if(inlineHash.current && location.hash===inlineHash.current)return;
      inlineHash.current='';
      const found = professors.find(p => location.hash === '#researcher/' + encodeURIComponent(p.id));
      if (found) {
        trigger.current='view-'+found.id;
        setActiveProfessorId(found.id);
      }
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
  const [wide,setWide]=useState(()=>matchMedia('(min-width: 1024px)').matches);
  useEffect(()=>{
    const media=matchMedia('(min-width: 1024px)');
    const resize=()=>setWide(media.matches);
    media.addEventListener('change',resize);
    return ()=>media.removeEventListener('change',resize);
  },[]);
  const [inspected,setInspected]=useState<string>();
  useEffect(()=>setInspected(undefined),[activeQuery]);
  const split=wide && activeTab==='ranked' && rankedMatches.length>0 && !detailDialogOpen;
  const selection=split ? rankedMatches.find(m=>m.professorId===inspected) ?? sections.find(s=>s.rows.length)?.rows[0] : undefined;
  useLayoutEffect(()=>{
    if(!split || selection?.professorId!==inspected)clearInlineHash();
    if(!split)return;
    const bar=document.getElementById('search-tools')!;
    const workspace=document.getElementById('workspace-content')!;
    const measure=()=>{
      const height=bar.offsetHeight;
      const pin=height<window.innerHeight*.32;
      bar.classList.toggle('pin-tools',pin);
      workspace.style.setProperty('--tools-height',(pin?height:0)+'px');
    };
    const observer=new ResizeObserver(measure);
    observer.observe(bar);
    measure();
    return ()=>{observer.disconnect();bar.classList.remove('pin-tools');workspace.style.removeProperty('--tools-height')};
  },[split,selection?.professorId,inspected]);
  const detailMatch = detailDialogOpen ? matches.find(match => match.professorId === activeProfessorId) : selection;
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

  useEffect(()=>{
    if (!detailDialogOpen) return;
    document.getElementById('researcher-name')?.focus({preventScroll:true});
    const escape=(event:KeyboardEvent)=>{if(event.key==='Escape') closeProfile()};
    window.addEventListener('keydown',escape);
    return ()=>{window.removeEventListener('keydown',escape);
      requestAnimationFrame(()=>{
        const target=trigger.current && document.getElementById(trigger.current);
        if (target) {
          target.focus({preventScroll:true});
          // A remounted comparison table starts at its first column.
          const table=target.closest<HTMLElement>('[aria-label="Application comparison"]');
          const cell=target.closest('th');
          if (cell && table) {
            const first=table.querySelector('th')?.getBoundingClientRect().width ?? 0;
            const bounds=cell.getBoundingClientRect();
            const region=table.getBoundingClientRect();
            if (bounds.right>region.right || bounds.left<region.left+first)
              table.scrollLeft+=bounds.left-region.left-first;
          }
        }
      })};
  },[detailDialogOpen]);
  useLayoutEffect(()=>{
    const key=detailDialogOpen?'detail':activeTab;
    window.scrollTo(0,key==='detail'?0:scrollPositions.current.get(key) ?? 0);
    if (detailDialogOpen) return;
    const remember=()=>scrollPositions.current.set(key,window.scrollY);
    window.addEventListener('scroll',remember);
    return ()=>window.removeEventListener('scroll',remember);
  },[activeTab,detailDialogOpen]);
  const returnToCard=()=>{
    clearInlineHash();
    const card=document.getElementById('view-'+detailProfessor?.id);
    card?.focus({preventScroll:true});
    card?.scrollIntoView({block:'center'});
  };
  const panel=detailProfessor && detailMatch && (
            <div key={detailProfessor.id} className="min-w-0"><ResearcherDetailPanel profile={studentProfile} onReturn={split?returnToCard:closeProfile} passive={split && inspected!==detailProfessor.id}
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
  );
  if (detailDialogOpen && detailProfessor && detailMatch) return (
    <main className="mf-shell min-h-dvh bg-background [overflow-wrap:anywhere]" aria-label={detailProfessor.fullName+' researcher profile'}>
      <header className="workspace-head border-b bg-background text-foreground"><div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4">
        <button className="font-serif text-xl font-semibold" onClick={closeProfile}><Brand/></button>
        <span className="text-sm">Researcher profile</span>
      </div></header>
      <div className="mx-auto max-w-6xl px-3 py-4 sm:px-6">
        {panel}
      </div>
    </main>
  );

  return (
    <div className="mf-shell flex min-h-dvh flex-col bg-background">
      <a className="sr-only focus:not-sr-only focus:p-2" href="#workspace-content">Skip to workspace</a>
      <header className="sticky top-0 z-20 [@media(max-height:480px)]:static shrink-0 workspace-head border-b bg-background text-foreground [&_svg]:text-current">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-2 px-3 py-2 sm:px-6">
          <button type="button" className="mr-auto flex min-h-11 items-center md:mr-4" aria-label="MentorFit discovery" onClick={returnToDiscovery}><Brand/></button>
          <nav aria-label="Workspace" className="order-last flex w-full justify-between gap-0 md:order-none md:mr-auto md:w-auto">
            <WorkspaceTab label="Discover" count={0} active={activeTab === 'ranked'} onClick={returnToDiscovery} />
            <WorkspaceTab label="Shortlist" count={shortlistIds.length} active={activeTab === 'shortlist'} onClick={() => { setActiveTab('shortlist'); }} />
            <WorkspaceTab label="Compare" count={comparisonIds.length} active={activeTab === 'compare'} onClick={() => setActiveTab('compare')} />
          </nav>
          <Button variant="outline" aria-pressed={activeTab==='profile'} disabled={isDiscoveringRecommendations} onClick={onEditProfile}><UserRound/>Research brief</Button>
          <Button variant="ghost" size="icon" aria-label="Workspace menu" onClick={() => setMobileMenuOpen(true)}><Menu /></Button>
        </div>
      </header>
      <main id="workspace-content" tabIndex={-1} key={activeTab} className="min-h-0 flex-1 [overflow-wrap:anywhere] px-3 py-4 sm:px-6 sm:py-6">
          <div className={split?"mx-auto max-w-[1440px]":"mx-auto max-w-5xl"}>
            <AnimatePresence mode="wait">
              {activeTab==='profile' ? <MyProfile key="profile" profile={studentProfile} storageKey={profileKey}
                edits={profileDraft} onEdit={setProfileDraft}
                onCancel={()=>{setProfileDraft(undefined);setActiveTab(beforeBrief.current)}}
                onSave={p=>{setProfileDraft(undefined);returnToDiscovery();onRunProfile(p)}}/> : activeTab === 'compare' ? (
                <motion.div key="compare" initial={false}>
                  <Button variant="outline" className="mb-4" onClick={returnToDiscovery}>Return to discovery</Button>
                  <ComparisonView hide={hideSame} setHide={setHideSame} priority={priority} setPriority={setPriority} onRemove={onToggleComparison}
                    profile={studentProfile}
                    professors={professors.filter((professor) => comparisonIdSet.has(professor.id))}
                    matches={matches.filter((match) => comparisonIdSet.has(match.professorId))}
                  />
                </motion.div>
              ) : (
                <motion.div key={activeTab} initial={false} className="space-y-3">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h1 className="font-serif text-2xl font-semibold sm:text-3xl">{activeTab==='shortlist'?'Shortlist':'Discover'}</h1>
                      <div className="flex items-center gap-3 text-xs text-muted-foreground">
                        {activeTab==='ranked' && <SavedSearches key={profileKey} storageKey={profileKey+'.searches'} profile={studentProfile}
                        disabled={isDiscoveringRecommendations} onRun={query=>{
                          setDiscoveryQuery(query.researchInterests);
                          setDiscoveryFilters(emptyFilters);
                          setDiscoverySource('all');
                          setIncludeWeak(false);
                          refine({...query,browseOnly:false});
                        }}/>}
                        <button className="min-h-10 text-accent hover:underline" onClick={()=>setBriefOpen(true)}>Help &amp; sources</button>
                      </div>
                    </div>
                  </div>
                  <section id="search-tools" className="space-y-2 bg-background py-1">
                    {activeTab==='ranked' && <>
                      <DiscoverySearch controls={controls} indexFilters={required} directoryQuery={studentProfile.directoryQuery} directoryMore={studentProfile.directoryMore} directoryOffset={studentProfile.directoryOffset} doctoral={doctoralOnly} value={discoveryQuery} setValue={setDiscoveryQuery} disabled={isDiscoveringRecommendations}
                        country={studentProfile.preferredCountries.length===1?studentProfile.preferredCountries[0]:''}
                        onAdvisor={facultyIndex?onAdvisor:undefined} onTopic={runTopic}/>
                    </>}
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm sm:gap-x-3">
                      <ResultsToolbar required={indexed?required:undefined} onApply={indexed?applyRequired:undefined} disabled={indexed && isDiscoveringRecommendations} hideInput={activeTab==='ranked'}
                    professors={professors} filters={filters} onFilters={setFilters} onClear={clearFilters}
                    search={search}
                    sourceFilter={sourceFilter}
                    sortMode={sortMode}
                    onSearchChange={setSavedQuery}
                    onSourceFilterChange={setSourceFilter}
                    onSortModeChange={setSortMode}
                  />
                      {activeTab==='ranked' && <select aria-label="Recruiting status" className="min-h-11 rounded-lg border bg-card px-2" value={recruiting} onChange={event=>setRecruiting(event.target.value)}>
                        <option value="">All recruiting statuses</option>
                        {['Open','Listed','Closed','Unknown'].map(status=><option key={status}>{status}</option>)}
                      </select>}
                      {activeTab==='ranked' && !studentProfile.directoryQuery && <>
                        <button aria-pressed={doctoralOnly} disabled={isDiscoveringRecommendations}
                          className="min-h-11 rounded-lg border px-3 text-sm font-semibold aria-pressed:bg-accent aria-pressed:text-accent-foreground"
                          onClick={()=>studentProfile.browseOnly?onEditProfile():refine({doctoralOnly:!doctoralOnly})}>Doctoral advisors</button>
                        {!studentProfile.browseOnly && <>
                          <select aria-label="Country" className="min-h-11 max-w-full rounded-lg border bg-card px-2" disabled={isDiscoveringRecommendations}
                            value={studentProfile.preferredCountries.join(',')} onChange={e=>{const v=e.target.value;refine({preferredCountries:isSupportedCountryCode(v)?[v]:[]})}}>
                            <option value="">All countries</option>
                            {studentProfile.preferredCountries.length>1 && <option value={studentProfile.preferredCountries.join(',')}>{studentProfile.preferredCountries.map(getCountryLabel).join(', ')}</option>}
                            {SUPPORTED_COUNTRIES.map(c=><option key={c.code} value={c.code}>{c.label}</option>)}
                          </select>
                          <details className="open:w-full">
                            <summary className="cursor-pointer py-2 font-semibold text-accent">Preferred methods · {studentProfile.methods.join(', ') || 'All methods'}</summary>
                            <div className="flex flex-wrap gap-x-5">{[...new Set([...METHOD_GROUPS.flatMap(g=>g.methods),...studentProfile.methods])].map(method=>{
                              const methods=studentProfile.methods;
                              return <label key={method} className="flex min-h-11 items-center gap-2"><input disabled={isDiscoveringRecommendations} type="checkbox" checked={methods.includes(method)}
                                onChange={e=>refine({methods:e.target.checked?[...methods,method]:methods.filter(t=>t!==method)})}/>{method}</label>
                            })}</div>
                          </details>
                        </>}
                      </>}
                    </div>
                  </section>
                    {activeTab==='ranked' && <div className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
                      {!studentProfile.directoryQuery && !studentProfile.browseOnly && <>
                        {focus.topic!==activeQuery && <p className="w-full">Research focus <strong className="text-foreground">{focus.topic}</strong></p>}
                        {focus.alternatives.length>0 && <div className="flex w-full flex-wrap items-center gap-2">
                          Search one part
                          {focus.alternatives.map(part=><button key={part} className="min-h-10 rounded-full border px-3 font-medium text-accent" disabled={isDiscoveringRecommendations} onClick={()=>runTopic(part)}>{part}</button>)}
                        </div>}
                        {!isDiscoveringRecommendations && discoveryState==='empty' && !doctoralOnly &&
                          <p className="w-full">No directory results for this topic. Try a broader phrase, search publications or paste a university profile URL.</p>}
                      </>}
                      {required && <p className="w-full break-words">Required · {[required.evidence==='authors'?'OpenAlex candidates':required.evidence==='faculty'?'University faculty listings':'',required.institution,required.department,required.method,required.projects?'US project investigators':''].filter(Boolean).join(' · ')}</p>}
                      {required?.evidence==='authors' && (doctoralOnly || required.department) && <p>OpenAlex candidates have no verified department or doctoral role. Remove one of these filters.</p>}
                      {required?.projects && (doctoralOnly || required.department) && <p>Project records cannot confirm a department or doctoral supervision. Remove one of these filters.</p>}
                      {relatedOnly && !professors.some(p=>!p.retainedFromPreviousSearch && p.publications.length) && <p className="w-full text-sm">No direct directory matches. Showing related fields to explore.</p>}
                      <strong aria-live="polite" className="text-sm text-foreground">
                        {sections[0].rows.length} university {sections[0].rows.length===1?'listing':'listings'} · {rankedMatches.length-sections[0].rows.length} other {rankedMatches.length-sections[0].rows.length===1?'lead':'leads'}
                      </strong>
                      {doctoralOnly && !studentProfile.browseOnly && !studentProfile.directoryQuery && !isDiscoveringRecommendations &&
                        discoveryState!=='error' && !rankedMatches.length && <div className="w-full">
                          No matches with documented doctoral roles under these filters. Program coverage is incomplete.
                          <button className="ml-2 min-h-11 font-semibold text-accent underline"
                            onClick={()=>refine({doctoralOnly:false})}>Include unverified roles</button>
                        </div>}
                      {sections.filter(s=>s.rows.length>0).length>1 && <nav aria-label="Jump to evidence" className="flex max-w-full flex-wrap gap-x-4">
                        <select className="min-h-11 max-w-full bg-background text-accent sm:hidden" aria-label="Jump to result type" value=""
                          onChange={e=>{const heading=document.getElementById('evidence-'+e.target.value);heading?.focus({preventScroll:true});heading?.scrollIntoView({block:'start'})}}>
                          <option value="" disabled>Jump to results</option>
                          {sections.map((s,i)=>s.rows.length>0 && <option value={i} key={s.heading}>{s.heading} ({s.rows.length})</option>)}
                        </select>
                        {sections.map((s,i)=>s.rows.length>0 && <button key={s.heading} className="hidden sm:inline-block min-h-11 font-semibold text-accent underline"
                          onClick={()=>{const heading=document.getElementById('evidence-'+i);heading?.focus({preventScroll:true});heading?.scrollIntoView({block:'start'})}}>{s.heading} ({s.rows.length})</button>)}
                      </nav>}
                      {discoveryMeta?.queryCount!==undefined && !discoveryMeta.expanded &&
                        <button className="min-h-10 font-semibold text-accent" disabled={isDiscoveringRecommendations} onClick={()=>onRefreshRecommendations(true)}>Expand discovery<span className="sr-only sm:not-sr-only"> · keep results</span></button>}
                      {!required?.projects && !required?.evidence && !studentProfile.directoryQuery && !studentProfile.browseOnly && studentProfile.researchInterests.trim() &&
                        <button className="min-h-10 font-semibold text-accent underline" disabled={isDiscoveringRecommendations} onClick={()=>onRefreshRecommendations(false,true)}>Search publications on OpenAlex</button>}
                      {discoveryMeta?.expanded && discoveryMeta.directoryPage!==undefined && !studentProfile.directoryQuery &&
                        (!authUser || authUser.plan==='pro') && (resultPages>1 || resultPage>0) &&
                        <nav aria-label="Search result pages" className="flex flex-wrap items-center gap-x-3">
                          <button disabled={isDiscoveringRecommendations || resultPage===0} className="min-h-11 font-semibold text-accent disabled:text-muted-foreground" onClick={()=>onRefreshRecommendations(true,false,resultPage-1)}>Previous results</button>
                          <span>Page {resultPage+1} of {Math.max(resultPage+1,resultPages)} · {discoveryMeta.poolSize} indexed candidates</span>
                          <button disabled={isDiscoveringRecommendations || resultPage+1>=resultPages} className="min-h-11 font-semibold text-accent disabled:text-muted-foreground" onClick={()=>onRefreshRecommendations(true,false,resultPage+1)}>Next results</button>
                        </nav>}
                      {facultyIndex && doctoralOnly && !rankedMatches.length && !isDiscoveringRecommendations &&
                        <p className="w-full">No directory listings match this filter.</p>}
                      {hasHiddenLeads && <label className="flex min-h-10 items-center gap-2"><input type="checkbox" checked={includeWeak} onChange={e=>setIncludeWeak(e.target.checked)}/>Explore additional research leads<span className="sr-only sm:not-sr-only"> and project investigators</span></label>}
                    </div>}
                  {activeTab==='shortlist' && shortlistIds.length>0 && <div className="flex flex-wrap items-center gap-3">
                    <Button variant={reading?'outline':'default'} aria-pressed={!reading} onClick={()=>setReading(false)}>Advisors</Button>
                    <Button variant={reading?'default':'outline'} aria-pressed={reading} onClick={()=>setReading(true)}>Saved papers ({professors.reduce((n,p)=>n+(shortlistedIds.has(p.id)?application(p).papers.length:0),0)})</Button>
                    <span className="text-sm text-muted-foreground">Search by researcher, paper title or private note.</span>
                  </div>}
                  {activeTab==='shortlist' && !reading && <ApplicationOverview records={professors.filter(p=>shortlistedIds.has(p.id))} onSelect={name=>{clearFilters();setSavedQuery(name)}}/>}
                  {activeTab === 'shortlist' && <details className="rounded-xl border bg-card px-3 text-sm open:pb-3">
                    <summary className="cursor-pointer py-2 font-semibold text-accent">Application filters and exports</summary>
                    <SavedTools records={professors.filter(p => shortlistedIds.has(p.id))} stage={stage} onStage={setStage}/>
                    <button className="min-h-10 text-xs font-medium text-accent underline" onClick={() => download('mentorfit-workspace.json',
                      JSON.stringify({ version: 1, studentProfile, professors, shortlistIds, comparisonIds, discoveryMeta }, null, 2))}>Download full workspace JSON</button>
                  </details>}
                  {isDiscoveringRecommendations && matches.length > 0 && <p role="status">Searching public records. Previous results remain available.</p>}
                  {discoveryState === 'empty' && matches.length > 0 && <p role="status">No new matches. Showing saved, compared or manually added profiles.</p>}
                  {(hasFilters || (indexed && studentProfile.preferredCountries.length>0)) && <Button variant="outline" onClick={clearFilters}>Clear filters</Button>}
                  {activeTab === 'shortlist' && !rankedMatches.length && (
                    <Button variant="outline" onClick={returnToDiscovery}>Return to discovery</Button>
                  )}
                  <div className={split?'workbench grid min-w-0 items-start gap-6':'grid min-w-0 gap-6'}>
                    <div className="min-w-0 space-y-6" onKeyDown={event=>{
                      if(!split || !['ArrowDown','ArrowUp'].includes(event.key) || !(event.target instanceof HTMLButtonElement) || !event.target.id.startsWith('view-'))return;
                      const buttons=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button[id^="view-"]'));
                      const next=buttons[buttons.indexOf(event.target)+(event.key==='ArrowDown'?1:-1)];
                      if(next){
                        event.preventDefault();
                        clearInlineHash();
                        setInspected(next.id.slice(5));
                        next.focus({preventScroll:true});
                        next.scrollIntoView({block:'center'});
                      }
                    }}>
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
                        <p role="status">Explore additional research leads to see related fields and project records.</p> :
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
                        sections.map(({heading,description,rows},i)=>rows.length>0 && (
                          <section key={heading} aria-label={heading || 'Saved researchers'} className="min-w-0">
                            {heading && <header className="mb-4 border-b pb-3">
                              <h2 id={'evidence-'+i} tabIndex={-1} className="scroll-mt-32 font-serif text-2xl">{heading} <span className="text-base text-muted-foreground">({rows.length})</span></h2>
                              <p className="text-sm text-muted-foreground">{description}</p>
                            </header>}
                            <div className="space-y-3">
                            {rows.map(match => {
                          const professor = professorMap.get(match.professorId);
                          if (!professor) {
                            return null;
                          }

                          return (
                            <div key={professor.id} data-selected={selection?.professorId===professor.id || undefined} className="min-w-0 space-y-2">
                              {!(activeTab === 'shortlist' && reading) && <ProfessorCard
                                profile={studentProfile}
                                professor={professor}
                                match={match}

                                isCompared={comparisonIdSet.has(professor.id)}
                                isShortlisted={shortlistedIds.has(professor.id)}
                                onSimilar={isDiscoveringRecommendations?undefined:term=>{
                                  setActiveTab('ranked');
                                  runTopic(term);
                                  window.scrollTo(0,0);
                                  document.getElementById('discover-query')?.focus();
                                }}
                                onOpenDetails={() => {
                                  if(split){
                                    inlineHash.current='#researcher/'+encodeURIComponent(professor.id);
                                    history.replaceState(history.state,'',inlineHash.current);
                                    flushSync(()=>setInspected(professor.id));
                                    const pane=document.getElementById('advisor-pane');
                                    pane?.scrollTo(0,0);
                                    if(pane && pane.getBoundingClientRect().top>window.innerHeight*.5) pane.scrollIntoView({block:'start'});
                                    document.getElementById('researcher-name')?.focus({preventScroll:true});
                                    return;
                                  }
                                  scrollPositions.current.set(activeTab,window.scrollY);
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
                            })}
                            </div>
                          </section>
                        ))
                      )}
                    </div>
                    {split && <aside id="advisor-pane" aria-label={detailProfessor?.fullName+' researcher profile'} key={detailProfessor?.id}
                      onKeyDown={event=>{if(event.key==='Escape')returnToCard()}}>{panel}</aside>}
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
          <DialogDescription>Research interests come from university profiles. Publication evidence reflects related papers. A faculty listing alone cannot confirm doctoral supervision or an opening.</DialogDescription>

          <AdmissionsExamples />
          <ProfileSummaryHeader studentProfile={studentProfile} professors={professors} shortlistCount={shortlistIds.length}
            shortlistLimit={getShortlistLimit(authUser)} discoveryMeta={discoveryMeta} />
        </DialogContent>
      </Dialog>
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
    <section aria-label="Comparison selection" className="md:sticky bottom-0 z-10 shrink-0 border-t border-border bg-card px-3 py-2 shadow-sm">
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

function WorkspaceTab({label,count,active,onClick,disabled}: {
  label: 'Discover' | 'Shortlist' | 'Compare';
  count: number;
  active: boolean;
  onClick: () => void;
  disabled?: boolean;
}) {
  const Icon = {Discover: Compass, Shortlist: Bookmark, Compare: GitCompareArrows}[label];
  const counted = label === 'Shortlist' || label === 'Compare';
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      aria-current={active ? 'page' : undefined}
      title={label === 'Compare' ? 'Select 2 to ' + MAX_COMPARISON_SIZE + ' researchers to compare' : undefined}
      className="workspace-tab">
      <Icon aria-hidden="true" size={17} strokeWidth={1.8}/>
      {label}
      {counted && <span className={count > 0 ? 'workspace-count' : 'sr-only'}>{count}</span>}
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
          ? 'Checking public research records.'
          : filteredSaved ? 'Clear filters to see your saved advisors. To add a paper, open a profile and choose Publications.'
          : isShortlistView
            ? 'Choose Save on a researcher to return to them here.'
            : hasFilters
              ? 'Clear the search or filters to widen the visible pool.'
              : hasCompletedSearch ? 'Try a broader research topic or remove a country restriction.' : 'Search by topic, name, university, department or public profile URL.'}
      </p>
      {!isDiscoveringRecommendations && !isShortlistView && !hasFilters && hasCompletedSearch && (
        <Button className="mt-4" onClick={onEditProfile}>Edit search</Button>
      )}
    </div>
  );
}
