import { programTerms, affiliationLabel, memorial, reviewed, validDirectory } from '@/lib/appointments';
import { MatchStatus } from './MatchStatus';
import { doctoral } from '@/lib/relevance';
import { readUsage, recordUsage } from '@/lib/usage';
import { buildDecisionBrief, publicProfile } from '@/lib/decision-brief';
import { SourceLine } from '../ProfessorCard';
import { Bookmark, BookmarkCheck, FileDown, GitCompareArrows } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { SectionLabel } from '@/components/ui/metric-card';
import { useEffect, useRef, useState } from 'react';
import type { MatchResult, Professor } from '@/types';
import { ResearchSections } from './ResearchSections';
import type { StudentProfile } from '@/types';


export function ResearcherDetailPanel({
  professor, profile, onReturn, onUpdate,
  match,
  isShortlisted,
  isCompared,
  canToggleShortlist,
  canToggleComparison,
  onToggleShortlist,
  onToggleComparison,
  onDownloadReport,
}: {
  professor: Professor;
  profile: StudentProfile;
  onReturn: () => void;
  onUpdate: (changes: Partial<Professor>) => void;
  match: MatchResult;
  isShortlisted: boolean;
  isCompared: boolean;
  canToggleShortlist: boolean;
  canToggleComparison: boolean;
  onToggleShortlist: () => void;
  onToggleComparison: () => void;
  onDownloadReport: () => void;
}) {
  const [rating, setRating] = useState<boolean | null>(null);
  const [enabled] = useState(() => !!readUsage());
  const inspected = useRef(false);
  useEffect(() => {
    if (!inspected.current) recordUsage('resultInspected');
    inspected.current = true;
  }, []);

  const review=reviewed(professor);
  const bio=review?.biography || (professor.bio && !professor.bio.includes('Last reported affiliation') ? professor.bio :
    validDirectory(professor) && professor.directory ? professor.fullName+' is listed in '+professor.directory.field+' at '+professor.institution+'.' : undefined);
  const [section,setSection]=useState('Overview');
  const sectionContent=useRef<HTMLDivElement>(null);
  const navigateSection=(label:string)=>{
    setSection(label);
    if (label==='Opportunities') recordUsage('fundingOpened');
    requestAnimationFrame(()=>sectionContent.current?.focus());
  };
  const brief = buildDecisionBrief(professor, match, profile);
  const source = publicProfile(professor);
  return (
    <div className="grid items-start gap-4 md:grid-cols-[14rem_minmax(0,1fr)]">
      <div data-section="Overview" className="flex items-start justify-between gap-4 py-2 sm:py-4 md:col-span-2">
        <div>
          <h1 id="researcher-name" tabIndex={-1} className="font-serif text-2xl font-semibold sm:text-3xl">{professor.fullName}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{[professor.institution, professor.department, professor.country].filter(Boolean).join(' • ')}</p>
        </div>
      </div>


      <nav aria-label="Researcher sections" className="sticky top-0 z-10 [@media(max-height:480px)]:static flex flex-wrap gap-x-3 border-b bg-background py-1 text-left text-xs md:flex-col md:border-0 md:text-sm [&_button]:text-left">
        <button className="min-h-11 font-semibold text-accent underline" onClick={onReturn}>← Back to results</button>
        {['Overview','Publications','Opportunities','Sources'].map(label =>
          <button key={label} aria-current={section===label?'location':undefined} className={`min-h-11 rounded-lg px-2 hover:underline ${section===label?'bg-accent/10 font-semibold':''}`} onClick={()=>navigateSection(label)}>{label}</button>)}
      </nav>
      <div role="region" aria-label={section} tabIndex={-1} ref={sectionContent} className="mf-panel flex min-w-0 flex-col gap-5 rounded-xl p-4 sm:p-6 [&_[data-section]]:scroll-mt-40 md:[&_[data-section]]:scroll-mt-6">
      <div hidden={section!=='Overview'} className="space-y-4">
      {enabled && <div className="flex flex-wrap items-center gap-2 text-sm" role="group" aria-label="Optional match feedback">
        {rating === null ? <>
          <span>Is this a useful research match?</span>
          {[true, false].map(value => <Button key={String(value)} variant="outline" onClick={() => {
            recordUsage(value ? 'useful' : 'notUseful');
            setRating(value);
          }}>{value ? 'Yes' : 'No'}</Button>)}
          <span className="text-muted-foreground">Feedback stays on this device.</span>
        </> : <span role="status">Thanks for rating this match.</span>}
      </div>}
      <section className="space-y-4 border-b pb-5">
        <h2 className="text-2xl font-semibold">Why this advisor matches</h2>
        <MatchStatus overview professor={professor} match={match} profile={profile}/>
        {bio && <p className="text-sm leading-relaxed">{bio}</p>}
        {memorial(professor) ? <a href={memorial(professor)} className="underline">Memorial · unavailable for supervision</a> : <p>{brief.reasons}</p>}
        <h2 className="border-t pt-5 text-xl font-semibold">Can I work with this researcher?</h2>
        <p className="text-sm">Student funding · {programTerms(professor,profile)?.support || 'Unknown'}</p>
        {review?.program?<a href={review.program} target="_blank" rel="noreferrer" className="text-sm text-accent underline">Check program admissions</a>:
          <a className="text-sm text-accent underline" target="_blank" rel="noreferrer" href={'https://www.google.com/search?q='+encodeURIComponent([professor.institution,professor.department,'PhD admissions funding'].join(' '))}>Find doctoral admissions and funding</a>}
        {source && <a href={source.url} target="_blank" rel="noreferrer" className="block text-sm text-accent underline">{source.label} · check openings</a>}
        <p className="text-sm">{affiliationLabel(professor)} · {review ? <a className="text-accent underline" href={review.faculty} target="_blank" rel="noreferrer">{professor.institution} · checked {review.checked}</a> : professor.institution}</p>
        <p className="text-sm">Supervisor eligibility · {doctoral(professor)?(review?'Potential PhD mentor listed':'Doctoral role documented'):'Unverified'}</p>
        {validDirectory(professor) && professor.directory && <a className="block text-sm text-accent underline" target="_blank" rel="noreferrer" href={professor.directory.source}>{professor.directory.role} · checked {professor.directory.checked}</a>}
        {review?.policy && <a className="text-sm text-accent underline" href={review.policy} target="_blank" rel="noreferrer">Additional program evidence</a>}
      </section>
      <div role="group" aria-label="Advisor actions" className="grid min-w-0 gap-2 sm:grid-cols-3">
        <Button className="h-auto min-h-11 min-w-0 whitespace-normal rounded-xl px-2 font-semibold leading-tight" onClick={onToggleShortlist} disabled={!canToggleShortlist}>
          {isShortlisted ? <BookmarkCheck className="mr-2 size-4" /> : <Bookmark className="mr-2 size-4" />}
          {isShortlisted ? 'Remove from shortlist' : 'Add to shortlist'}
        </Button>
        <Button variant={isCompared ? 'default' : 'outline'} className="h-auto min-h-11 min-w-0 whitespace-normal rounded-xl px-2 font-semibold leading-tight" onClick={onToggleComparison} disabled={!canToggleComparison}>
          <GitCompareArrows className="mr-2 size-4" />
          {isCompared ? 'Remove from compare' : 'Add to compare'}
        </Button>
        <Button variant="outline" className="h-auto min-h-11 min-w-0 whitespace-normal rounded-xl px-2 font-semibold leading-tight" onClick={onDownloadReport}>
          <FileDown className="mr-2 size-4" />
          Download report
        </Button>
      </div>
      </div>
      <ResearchSections section={section} onAll={()=>navigateSection('Publications')} professor={professor} profile={profile} onUpdate={onUpdate}
        saved={isShortlisted} canSave={canToggleShortlist} onSave={onToggleShortlist} />
      <div hidden={section!=='Sources'}>
      <h2 className="font-serif text-2xl" data-section="Sources">Sources</h2>
      <div className="min-w-0">
        <SourceLine professor={professor} />
        {source && <a href={source.url} target="_blank" rel="noreferrer" className="font-medium text-accent underline">{source.label}</a>}
        <details className="mt-3 text-sm [overflow-wrap:anywhere]">
          <summary className="cursor-pointer font-semibold">Identity and source records</summary>
          <h4 className="mt-3 font-semibold">Verification history</h4>
          {professor.directory && <p>{professor.directory.checked} · {professor.directory.role}</p>}
          {professor.identityResolution?.warnings.map(warning => <p key={warning}>{warning}</p>)}
          {professor.aliases?.length ? <p>Also listed as {professor.aliases.join(', ')}</p> : null}
          {professor.institutionId && <p>{professor.institutionId}</p>}
          {professor.affiliationHistory?.map((item, i) => <p key={i}>{item.institution} · {item.years.join(', ')}</p>)}
          {!professor.claims?.length && <p>No dated source records available.</p>}
          {professor.claims?.slice().sort((a,b)=>Date.parse(b.retrievedAt)-Date.parse(a.retrievedAt)).map((claim, i) => <div className="mt-2" key={i}>
            <p>{claim.label} · {claim.value}</p>
            <p>{claim.extraction} · {claim.retrievedAt}{claim.conflict && ' · Conflicting records'}</p>
            {/^https:\/\//i.test(claim.source) ? <a className="underline" href={claim.source} target="_blank" rel="noreferrer">{claim.source}</a> : claim.source}
          </div>)}
        </details>
        <details className="mt-4">
          <summary className="cursor-pointer font-semibold">How matching works</summary>
          <p className="my-3 text-sm">Topics come first. A strong match requires a verified institutional listing and two distinct relevant papers in five years, including one within three years. A single paper is a lead. Methods alone cannot establish fit.</p>
          <p className="text-sm">We look for direct terms and related phrases in papers, giving older work less weight. A verified listing confirms institutional evidence. Only a separate doctoral listing establishes supervision. Recruiting requires evidence for the selected cycle.</p>
        </details>
      </div>
      {professor.highlights?.length ? (
        <div className="space-y-3 rounded-2xl border border-border bg-background/45 p-4">
          <SectionLabel muted>Public signals</SectionLabel>
          <div className="space-y-2">
            {professor.highlights.map((highlight) => (
              <div key={highlight} className="rounded-xl border border-border p-3 text-sm leading-relaxed">
                {highlight}
              </div>
            ))}
          </div>
        </div>
      ) : null}


    </div></div>
</div>
  );
}
