import { readUsage, recordUsage } from '@/lib/usage';
import { buildDecisionBrief, publicProfile } from '@/lib/decision-brief';
import { SourceLine } from '../ProfessorCard';
import type { ReactNode } from 'react';
import { AlertTriangle, Bookmark, BookmarkCheck, FileDown, GitCompareArrows, ShieldCheck } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { MetricCard, SectionLabel, StatusPill } from '@/components/ui/metric-card';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { confidenceToTone, scoreToTone } from '@/lib/design-tokens';
import { formatDisplayBand, getCompletenessMeta, getConfidenceMeta, getIdentityMeta, getProvenanceBadges, getSourceCoverageText } from '@/lib/provenance';
import type { MatchResult, Professor } from '@/types';
import { ResearchSections } from './ResearchSections';
import { directoryEntry } from '@/lib/opportunities';
import type { StudentProfile } from '@/types';
import { SourceBadgeRow } from './SourceBadgeRow';
import { ScoreAuditPanel } from './ScoreAuditPanel';

const RadarChartComponent = lazy(() => import('../RadarChart')
  .then(m => ({ default: m.RadarChartComponent }))
  .catch(() => ({ default: () => null })));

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
  const entry = directoryEntry(professor);
  const brief = buildDecisionBrief(professor, match, profile);
  const source = publicProfile(professor);
  const confidence = getConfidenceMeta(match);
  const identity = getIdentityMeta(professor);
  const completeness = getCompletenessMeta(professor);
  const provenanceBadges = getProvenanceBadges(professor);

  return (
    <div className="mf-panel-strong flex min-w-0 flex-col gap-5 rounded-[28px] p-3 sm:p-5">
      <nav aria-label="Researcher sections" className="flex flex-wrap items-center gap-x-3 text-xs">
        <button className="min-h-11 font-semibold text-accent underline" onClick={onReturn}>← Back to results</button>
        {['Overview', 'Publications', 'Funding & Projects', 'Lab & Students', 'Admissions & Recruiting', 'Evidence & Methodology'].map(label =>
          <button key={label} className="min-h-11 hover:underline" onClick={event => {
            if (label === 'Funding & Projects') recordUsage('fundingOpened');
            const node = (event.currentTarget as HTMLElement).closest('[role=dialog]')?.querySelector<HTMLElement>('[data-section="' + label + '"]');
            if (node) { node.tabIndex = -1; node.focus({ preventScroll: true }); node.scrollIntoView({ block: 'start' }); }
          }}>{label}</button>)}
      </nav>
      {enabled && <div className="flex flex-wrap items-center gap-2 text-sm" role="group" aria-label="Optional match feedback">
        {rating === null ? <>
          <span>Is this a useful research match?</span>
          {[true, false].map(value => <Button key={String(value)} variant="outline" onClick={() => {
            recordUsage(value ? 'useful' : 'notUseful');
            setRating(value);
          }}>{value ? 'Yes' : 'No'}</Button>)}
          <span className="text-muted-foreground">Local feedback only. Rankings stay the same.</span>
        </> : <span role="status">Thanks for rating this match.</span>}
      </div>}
      <div data-section="Overview" className="flex items-start justify-between gap-4">
        <div>
          <SectionLabel>Evidence dossier</SectionLabel>
          <h3 className="mt-2 text-2xl font-bold">{professor.fullName}</h3>
          <p className="mt-2 text-sm text-muted-foreground">{[professor.institution, professor.department, professor.country].filter(Boolean).join(' • ')}</p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-4xl font-bold text-accent">{match.overallScore}</p>
          <p className="text-xs font-semibold text-muted-foreground">Overall</p>
        </div>
      </div>

      <div>
        <SourceLine professor={professor} />
        {source && <a href={source.url} target="_blank" rel="noreferrer" className="font-medium text-accent underline">{source.label}</a>}
      </div>
      <div className="space-y-2 text-sm">
        <p>{brief.reasons}</p>
        <p>{entry ? <a className="text-accent underline" target="_blank" rel="noreferrer" href={entry.faculty}>{entry.role} · faculty directory</a> : professor.reportedRole ? professor.reportedRole + ' · reported on ORCID' : 'Role and supervision unverified.'}</p>
        <p>{match.assessment?.opportunity ?? 'Recruiting and student funding unverified.'}</p>
        <p className="font-semibold">{brief.nextQuestion}</p>
      </div>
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
      <ResearchSections professor={professor} profile={profile} onUpdate={onUpdate}
        saved={isShortlisted} canSave={canToggleShortlist} onSave={onToggleShortlist} />
      <h3 className="font-serif text-2xl" data-section="Evidence & Methodology">Evidence &amp; Methodology</h3>
      <SourceBadgeRow badges={provenanceBadges} />

      <div className="grid gap-3 sm:grid-cols-3">
        <MetricCard label="Fit" value={match.fitScore} tone={scoreToTone(match.fitScore)} barValue={match.fitScore} />
        <MetricCard label="Evidence" value={match.evidenceConfidenceScore} tone={confidenceToTone(match.evidenceConfidenceScore)} barValue={match.evidenceConfidenceScore} />
        <MetricCard label="Band" value={formatDisplayBand(match.displayBand)} tone={scoreToTone(match.fitScore)} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <TrustCard
          icon={<ShieldCheck className="size-4" />}
          label={formatDisplayBand(match.displayBand)}
          summary={`Fit ${match.fitScore}; evidence confidence ${match.evidenceConfidenceScore}. These are separated so a strong topical fit can still carry source caveats.`}
          tone={confidence.tone}
        />
        <TrustCard
          icon={<ShieldCheck className="size-4" />}
          label={confidence.label}
          summary={confidence.summary}
          tone={confidence.tone}
        />
        <TrustCard
          icon={<Bookmark className="size-4" />}
          label={identity.label}
          summary={identity.summary}
          tone={identity.tone}
        />
        <TrustCard
          icon={<Bookmark className="size-4" />}
          label={completeness.label}
          summary={getSourceCoverageText(professor)}
          tone={completeness.tone}
        />
      </div>

      <div className="flex flex-col items-center justify-center rounded-2xl border border-border/60 bg-muted/20">
        <div aria-hidden="true"><Suspense fallback={null}><RadarChartComponent match={match} size={220} /></Suspense></div>
        <details className="w-full p-3 text-sm">
          <summary className="cursor-pointer py-2">Research alignment chart scores</summary>
          <dl>
            {Object.entries(match.subscores).map(([key, value]) => (
              <div key={key} className="flex flex-wrap justify-between gap-2">
                <dt className="capitalize">{key === 'careerAlignment' ? 'Career alignment' : key}</dt>
                <dd>{value} out of 100</dd>
              </div>
            ))}
          </dl>
        </details>
      </div>

      <div className="rounded-2xl border border-border bg-background/45 p-4">
        <SectionLabel muted>Summary</SectionLabel>
        {match.assessment && <div className="mt-2 space-y-1 text-sm">
          <p>{match.assessment.geography} · {match.assessment.role} · Supervision unconfirmed</p>
          <p>{match.assessment.opportunity}</p>
          <p>{match.assessment.group} · {match.assessment.methods === null ? 'Methods unknown or unspecified' : 'Requested methods covered ' + match.assessment.methods + '%'}</p>
        </div>}
        <details className="mt-3 text-sm [overflow-wrap:anywhere]">
          <summary className="cursor-pointer font-semibold">Identity and source records</summary>
          {professor.identityResolution?.warnings.map(warning => <p key={warning}>{warning}</p>)}
          {professor.aliases?.length ? <p>Also listed as {professor.aliases.join(', ')}</p> : null}
          {professor.institutionId && <p>{professor.institutionId}</p>}
          {professor.affiliationHistory?.map((item, i) => <p key={i}>{item.institution} · {item.years.join(', ')}</p>)}
          {!professor.claims?.length && <p>No dated source records available.</p>}
          {professor.claims?.map((claim, i) => <div className="mt-2" key={i}>
            <p>{claim.label} · {claim.value}</p>
            <p>{claim.extraction} · {claim.confidence} confidence · {claim.retrievedAt}{claim.conflict && ' · Conflicting records'}</p>
            {/^https:\/\//i.test(claim.source) ? <a className="underline" href={claim.source} target="_blank" rel="noreferrer">{claim.source}</a> : claim.source}
          </div>)}
        </details>
        <p className="mt-3 text-sm leading-relaxed">{match.explanation}</p>
      </div>

      <div className="space-y-3 rounded-2xl border border-border bg-background/45 p-4">
        <SectionLabel muted>Evidence</SectionLabel>
        {match.evidence.map((item) => (
          <div key={item}>
            <EvidenceRow text={item} />
          </div>
        ))}
      </div>

      <div className="space-y-3 rounded-2xl border border-amber-500/25 bg-amber-500/10 p-4">
        <SectionLabel muted>Caveats</SectionLabel>
        {match.caveats.map((item) => (
          <div key={item}>
            <CaveatRow text={item} />
          </div>
        ))}
      </div>



      <ScoreAuditPanel match={match} />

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


    </div>
  );
}

function TrustCard({
  icon,
  label,
  summary,
  tone,
}: {
  icon: ReactNode;
  label: string;
  summary: string;
  tone: 'default' | 'success' | 'warning';
}) {
  return (
    <div className={`rounded-2xl border p-4 ${toneClassName(tone)}`}>
      <div className="flex items-center gap-2 text-sm font-semibold">
        {icon}
        <StatusPill tone={tone === 'success' ? 'strong' : tone === 'warning' ? 'review' : 'neutral'}>
          {label}
        </StatusPill>
      </div>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{summary}</p>
    </div>
  );
}

function EvidenceRow({ text }: { text: string }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-border bg-card/35 p-3 text-sm leading-relaxed">
      <Badge variant="outline" className="mt-0.5 rounded-full border-success/20 bg-success/10 text-success">
        Evidence
      </Badge>
      <span>{text}</span>
    </div>
  );
}

function CaveatRow({ text }: { text: string }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-amber-500/20 bg-background/35 p-3 text-sm leading-relaxed">
      <AlertTriangle className="mt-0.5 size-4 text-amber-500" />
      <span>{text}</span>
    </div>
  );
}

function toneClassName(tone: 'default' | 'success' | 'warning') {
  if (tone === 'success') {
    return 'border-success/20 bg-success/5';
  }

  if (tone === 'warning') {
    return 'border-amber-500/20 bg-amber-500/5';
  }

  return 'border-border bg-background/45';
}
