import type { ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, ClipboardCheck } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { EvidenceMeter, MetricCard, SectionLabel } from '@/components/ui/metric-card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { confidenceToTone, scoreToTone } from '@/lib/design-tokens';
import type { MatchResult, ScoreAuditDimension } from '@/types';

export function ScoreAuditPanel({ match, compact = false }: { match: MatchResult; compact?: boolean }) {
  return (
    <div className="space-y-4 rounded-2xl border border-border bg-background/55 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <SectionLabel muted>Why this score?</SectionLabel>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{match.scoreAudit.finalReason}</p>
        </div>
        <Badge variant="outline" className="rounded-full border-accent/20 bg-accent/10 text-accent">
          {match.scoreAudit.scoreVersion}
        </Badge>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <MetricCard label="Fit score" value={match.fitScore} tone={scoreToTone(match.fitScore)} barValue={match.fitScore} />
        <MetricCard label="Evidence" value={match.evidenceConfidenceScore} tone={confidenceToTone(match.evidenceConfidenceScore)} barValue={match.evidenceConfidenceScore} />
        <MetricCard label="Overall" value={match.overallScore} tone={scoreToTone(match.overallScore)} barValue={match.overallScore} />
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card/45">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableHead className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">Dimension</TableHead>
              <TableHead className="text-right text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">Raw</TableHead>
              <TableHead className="text-right text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">Weight</TableHead>
              <TableHead className="text-right text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">Contribution</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {match.scoreAudit.weightedInputs.map((input) => (
              <TableRow key={input.dimension} className="border-border">
                <TableCell className="text-xs font-semibold">{formatAuditDimension(input.dimension)}</TableCell>
                <TableCell className="text-right text-xs">
                  <div className="ml-auto w-28">
                    <span className="mb-1 block text-right font-semibold">{input.rawScore}</span>
                    <EvidenceMeter value={input.rawScore} tone={scoreToTone(input.rawScore)} />
                  </div>
                </TableCell>
                <TableCell className="text-right text-xs">{formatWeight(input.weight)}</TableCell>
                <TableCell className="text-right text-xs">
                  <div className="ml-auto w-28">
                    <span className="mb-1 block text-right font-semibold">{input.weightedContribution.toFixed(1)}</span>
                    <EvidenceMeter value={input.weightedContribution} tone={scoreToTone(input.weightedContribution)} />
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {!compact ? (
        <div className="grid gap-3 md:grid-cols-2">
          <AuditList
            icon={<CheckCircle2 className="size-4 text-success" />}
            title="Source agreement"
            items={match.scoreAudit.sourceAgreement}
            fallback="No cross-source agreement was available."
          />
          <AuditList
            icon={<AlertTriangle className="size-4 text-amber-500" />}
            title="Missing evidence"
            items={match.scoreAudit.missingEvidence}
            fallback="No major missing evidence item was recorded."
          />
          <AuditList
            icon={<AlertTriangle className="size-4 text-amber-500" />}
            title="Caveats and conflicts"
            items={match.scoreAudit.sourceConflicts}
            fallback="No source conflict was recorded."
          />
          <AuditList
            icon={<ClipboardCheck className="size-4 text-accent" />}
            title="Verify before outreach"
            items={match.scoreAudit.manualVerificationSuggestions}
            fallback="Review recent work and lab page before outreach."
          />
        </div>
      ) : null}
    </div>
  );
}

function AuditList({
  icon,
  title,
  items,
  fallback,
}: {
  icon: ReactNode;
  title: string;
  items: string[];
  fallback: string;
}) {
  const visibleItems = items.length > 0 ? items : [fallback];

  return (
    <div className="rounded-xl border border-border bg-card/35 p-3">
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-muted-foreground">
        {icon}
        {title}
      </div>
      <div className="mt-3 space-y-2">
        {visibleItems.map((item) => (
          <p key={item} className="text-sm leading-relaxed">
            {item}
          </p>
        ))}
      </div>
    </div>
  );
}

function formatWeight(weight: number) {
  return `${Math.round(weight <= 1 ? weight * 100 : weight)}%`;
}

export function formatAuditDimension(dimension: ScoreAuditDimension) {
  switch (dimension) {
    case 'topic':
      return 'Topic fit';
    case 'methods':
      return 'Methods fit';
    case 'trajectory':
      return 'Trajectory';
    case 'activity':
      return 'Activity';
    case 'network':
      return 'Network';
    case 'advisingEvidence':
      return 'Advising evidence';
    case 'careerAlignment':
      return 'Career alignment';
    case 'sourceConfidence':
      return 'Source confidence';
    case 'identityConfidence':
      return 'Identity confidence';
    default:
      return dimension;
  }
}
