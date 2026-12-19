import { AdmissionsEvidence } from './AdmissionsEvidence';
import { ArrowUpRight, BookOpen, CircleHelp } from 'lucide-react';
import { getAdmissionRecord } from '@/lib/admissions-evidence';
import { buildDecisionBrief } from '@/lib/decision-brief';
import type { MatchResult, Professor, StudentProfile } from '@/types';

export function DecisionBrief({ professor, match, profile, compare = false }: {
  professor: Professor;
  match: MatchResult;
  profile: StudentProfile;
  compare?: boolean;
}) {
  const { reasons, reading, profileSource, nextQuestion } = buildDecisionBrief(professor, match, profile);
  const admissions = getAdmissionRecord(professor);
  const readingLabel = reading ? `${reading.publication.title} (${reading.publication.year})` : '';
  const linkClass = 'inline-flex w-fit max-w-full items-baseline gap-1 text-sm font-semibold text-accent underline decoration-accent/40 underline-offset-4 hover:decoration-accent focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent';

  return (
    <div className="min-w-0 space-y-4 text-sm">
      <div>
        <p className="mb-1 text-xs font-bold text-foreground">Why it might fit</p>
        <p className="leading-relaxed text-muted-foreground">{reasons}</p>
      </div>
      <div className="flex min-w-0 gap-2.5 rounded-xl border border-border bg-muted/25 px-3 py-2.5">
        <BookOpen aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-accent" />
        <div className="min-w-0">
          <p className="mb-1 text-xs font-bold text-foreground">{compare ? 'Paper to read' : 'Research evidence'}</p>
          {reading?.url ? (
            <a className={linkClass} href={reading.url} target="_blank" rel="noreferrer">
              <span className="[overflow-wrap:anywhere]">{readingLabel}</span><ArrowUpRight aria-hidden="true" className="size-3 shrink-0" />
            </a>
          ) : reading ? <p className="leading-relaxed text-muted-foreground">{readingLabel} <span className="text-xs">(no direct paper link)</span></p>
            : <p className="text-muted-foreground">No paper record available.</p>}
          {profileSource && (compare || !reading?.url) ? (
            <a className={`${linkClass} ${reading ? 'mt-2' : 'mt-1'}`} href={profileSource.url} target="_blank" rel="noreferrer">
              {profileSource.label}<ArrowUpRight aria-hidden="true" className="size-3 shrink-0" />
            </a>
          ) : null}
        </div>
      </div>
      {compare ? (
        <div className="space-y-3 border-t border-border pt-4">
          <p className="text-xs font-bold">Can I still apply?</p>
          <AdmissionsEvidence professor={professor} />
          <p className="flex items-start gap-2 leading-relaxed text-muted-foreground">
            <CircleHelp aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-accent" />
            <span><strong className="text-foreground">Question to ask:</strong> {nextQuestion}</span>
          </p>
        </div>
      ) : <p className="text-xs text-muted-foreground"><strong className="text-foreground">Recruiting:</strong> {admissions ? `See admissions evidence for ${admissions.cycle}.` : 'Not verified. Check the current admissions cycle.'}</p>}
    </div>
  );
}
