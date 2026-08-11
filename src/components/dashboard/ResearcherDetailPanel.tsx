import type { ReactNode } from 'react';
import { AlertTriangle, Bookmark, BookmarkCheck, FileDown, GitCompareArrows, ShieldCheck } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { MetricCard, SectionLabel, StatusPill } from '@/components/ui/metric-card';
import { RadarChartComponent } from '@/components/RadarChart';
import { confidenceToTone, scoreToTone } from '@/lib/design-tokens';
import { formatDisplayBand, getCompletenessMeta, getConfidenceMeta, getIdentityMeta, getProvenanceBadges, getSourceCoverageText } from '@/lib/provenance';
import type { MatchResult, Professor } from '@/types';
import { SourceBadgeRow } from './SourceBadgeRow';
import { ScoreAuditPanel } from './ScoreAuditPanel';

export function ResearcherDetailPanel({
  professor,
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
  match: MatchResult;
  isShortlisted: boolean;
  isCompared: boolean;
  canToggleShortlist: boolean;
  canToggleComparison: boolean;
  onToggleShortlist: () => void;
  onToggleComparison: () => void;
  onDownloadReport: () => void;
}) {
  const confidence = getConfidenceMeta(match);
  const identity = getIdentityMeta(professor);
  const completeness = getCompletenessMeta(professor);
  const provenanceBadges = getProvenanceBadges(professor);

  return (
    <div className="mf-panel-strong flex flex-col gap-5 rounded-[28px] p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <SectionLabel>Evidence dossier</SectionLabel>
          <h3 className="mt-2 text-2xl font-bold">{professor.fullName}</h3>
          <p className="mt-2 text-sm text-muted-foreground">{[professor.institution, professor.department, professor.country].filter(Boolean).join(' • ')}</p>
        </div>
        <div className="text-right">
          <p className="text-4xl font-bold text-accent">{match.overallScore}</p>
          <p className="text-xs font-semibold text-muted-foreground">Overall</p>
        </div>
      </div>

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

      <div className="flex aspect-square items-center justify-center rounded-2xl border border-border/60 bg-muted/20">
        <RadarChartComponent match={match} size={220} />
      </div>

      <div className="rounded-2xl border border-border bg-background/45 p-4">
        <SectionLabel muted>Summary</SectionLabel>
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

      {professor.fundingEvidence ? (
        <div className="space-y-3 rounded-2xl border border-success/25 bg-success/5 p-4">
          <SectionLabel muted>NIH funding evidence</SectionLabel>
          <p className="text-sm leading-relaxed">
            {professor.fundingEvidence.activeProjectCount} active NIH project{professor.fundingEvidence.activeProjectCount === 1 ? '' : 's'} matched for FY{professor.fundingEvidence.mostRecentFiscalYear}
            {professor.fundingEvidence.totalAwardAmount ? `, totaling $${professor.fundingEvidence.totalAwardAmount.toLocaleString()}` : ''}.
          </p>
          {professor.fundingEvidence.projectTitles.map((title) => (
            <p key={title} className="rounded-xl border border-success/15 bg-background/35 p-3 text-sm">{title}</p>
          ))}
          <p className="text-xs leading-relaxed text-muted-foreground">{professor.fundingEvidence.caveat} ScienceDex is cited for its transparent NIH funding methodology; the record is queried from NIH RePORTER.</p>
          {professor.fundingEvidence.reporterUrl ? (
            <a className="text-sm font-semibold text-accent hover:underline" href={professor.fundingEvidence.reporterUrl} target="_blank" rel="noreferrer">View source record in NIH RePORTER</a>
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-2 sm:grid-cols-3">
        <Button className="h-11 rounded-xl font-semibold" onClick={onToggleShortlist} disabled={!canToggleShortlist}>
          {isShortlisted ? <BookmarkCheck className="mr-2 size-4" /> : <Bookmark className="mr-2 size-4" />}
          {isShortlisted ? 'Remove from shortlist' : 'Add to shortlist'}
        </Button>
        <Button variant={isCompared ? 'default' : 'outline'} className="h-11 rounded-xl font-semibold" onClick={onToggleComparison} disabled={!canToggleComparison}>
          <GitCompareArrows className="mr-2 size-4" />
          {isCompared ? 'Remove from compare' : 'Add to compare'}
        </Button>
        <Button variant="outline" className="h-11 rounded-xl font-semibold" onClick={onDownloadReport}>
          <FileDown className="mr-2 size-4" />
          Download report
        </Button>
      </div>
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
