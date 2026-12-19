import { AdmissionsPanel } from './AdmissionsEvidence';
import type { ReactNode } from 'react';
import { AlertTriangle, Bookmark, BookmarkCheck, FileDown, GitCompareArrows, ShieldCheck } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { MetricCard, SectionLabel, StatusPill } from '@/components/ui/metric-card';
import { RadarChartComponent } from '@/components/RadarChart';
import { confidenceToTone, scoreToTone } from '@/lib/design-tokens';
import { formatDisplayBand, getCompletenessMeta, getConfidenceMeta, getIdentityMeta, getProvenanceBadges, getSourceCoverageText } from '@/lib/provenance';
import type { MatchResult, Professor } from '@/types';
import { AdvisorAwards } from './AdvisorAwards';
import { SourceBadgeRow } from './SourceBadgeRow';
import { ScoreAuditPanel } from './ScoreAuditPanel';

const detailActionClass = 'h-auto min-h-11 min-w-0 gap-2 rounded-xl px-3 py-2 text-center font-semibold leading-tight whitespace-normal';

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
    <div className="@container/dossier mf-panel-strong flex flex-col gap-5 rounded-[28px] p-5">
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

      <AdmissionsPanel professor={professor} />

      <div key={JSON.stringify([professor.id, professor.fullName, professor.institution])}><AdvisorAwards professor={professor} /></div>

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

      <div role="group" aria-label="Advisor actions" className="grid min-w-0 grid-cols-1 gap-2 @[21rem]/dossier:grid-cols-2">
        <Button className={detailActionClass} onClick={onToggleShortlist} disabled={!canToggleShortlist}>
          {isShortlisted ? <BookmarkCheck aria-hidden="true" className="size-4" /> : <Bookmark aria-hidden="true" className="size-4" />}
          <span className="min-w-0 [overflow-wrap:anywhere]">{isShortlisted ? 'Remove from shortlist' : 'Add to shortlist'}</span>
        </Button>
        <Button variant={isCompared ? 'default' : 'outline'} className={detailActionClass} onClick={onToggleComparison} disabled={!canToggleComparison}>
          <GitCompareArrows aria-hidden="true" className="size-4" />
          <span className="min-w-0 [overflow-wrap:anywhere]">{isCompared ? 'Remove from compare' : 'Add to compare'}</span>
        </Button>
        <Button variant="outline" className={`${detailActionClass} col-span-full`} onClick={onDownloadReport}>
          <FileDown aria-hidden="true" className="size-4" />
          <span className="min-w-0 [overflow-wrap:anywhere]">Download report</span>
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
