import { Badge } from '@/components/ui/badge';
import { CAREER_GOAL_OPTIONS, getPreferencePreset } from '@/lib/profile-config';
import type { DiscoveryMeta, Professor, StudentProfile } from '@/types';

export function ProfileSummaryHeader({
  studentProfile,
  professors,
  shortlistCount,
  shortlistLimit,
  discoveryMeta,
}: {
  studentProfile: StudentProfile;
  professors: Professor[];
  shortlistCount: number;
  shortlistLimit: number;
  discoveryMeta: DiscoveryMeta | null;
}) {
  const discoveredCount = professors.filter((professor) => professor.profileOrigin === 'discovery').length;
  const manualCount = professors.filter((professor) => professor.profileOrigin === 'user').length;
  const preset = getPreferencePreset(studentProfile.preferencePreset);
  const careerGoalLabel = CAREER_GOAL_OPTIONS.find((option) => option.id === studentProfile.careerGoal)?.title ?? studentProfile.careerGoal;
  const focusTags = [...new Map([studentProfile.primaryTopic || '',...(studentProfile.interestTags ?? []), ...studentProfile.methods].filter(Boolean).map(t=>[t.toLowerCase(),t])).values()].slice(0,6);

  return (
    <section className="mf-profile-strip">
      <div className="min-w-0">
        <p className="mf-muted-kicker">Your research brief</p>
        <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 className="text-2xl font-bold tracking-tight md:text-3xl">{studentProfile.field}</h1>
          <span className="text-sm text-muted-foreground">{careerGoalLabel}</span>
        </div>
        <div className="hidden sm:block">
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground">{studentProfile.researchInterests}</p>
          {focusTags.length > 0 ? (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {focusTags.map((tag) => <Badge key={tag} variant="outline" className="border-border bg-card/40 text-muted-foreground">{tag}</Badge>)}
            </div>
          ) : null}
        </div>
        <details className="mt-3 sm:hidden">
          <summary className="cursor-pointer text-xs font-semibold text-accent">View research brief</summary>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{studentProfile.researchInterests}</p>
          {focusTags.length > 0 ? (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {focusTags.map((tag) => <Badge key={tag} variant="outline" className="border-border bg-card/40 text-muted-foreground">{tag}</Badge>)}
            </div>
          ) : null}
        </details>
      </div>

      <div className="mf-profile-metrics">
        <Metric value={discoveredCount} label="discovered" />
        <Metric value={`${shortlistCount}/${shortlistLimit}`} label="shortlisted" />
        <Metric value={preset.label} label="ranking lens" text />
      </div>

      <details className="mf-source-details">
        <summary>Data coverage <span>{manualCount > 0 ? `+ ${manualCount} manual` : 'View sources'}</span></summary>
        {discoveryMeta ? (
          <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {discoveryMeta.sources.map((source) => (
              <div key={source.source} className="rounded-lg border border-white/10 bg-black/15 p-2.5 text-xs">
                <div className="flex items-center justify-between gap-2 font-semibold">
                  <span>{formatSourceName(source.source)}</span>
                  <span className={source.status === 'success' ? 'text-success' : source.status === 'degraded' ? 'text-amber-400' : 'text-muted-foreground'}>{source.status}</span>
                </div>
                <p className="mt-1 leading-relaxed text-muted-foreground">{source.detail}</p>
              </div>
            ))}
          </div>
        ) : <p className="mt-2 text-xs text-muted-foreground">Coverage will appear once discovery finishes.</p>}
      </details>
    </section>
  );
}

function Metric({ value, label, text = false }: { value: string | number; label: string; text?: boolean }) {
  return (
    <div>
      <p className={text ? 'text-sm font-semibold' : 'text-xl font-bold text-accent'}>{value}</p>
      <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{label}</p>
    </div>
  );
}

function formatSourceName(source: DiscoveryMeta['sources'][number]['source']) {
  return ({ openAlex: 'OpenAlex', orcid: 'ORCID', semanticScholar: 'Semantic Scholar', facultyPages: 'Faculty pages', nihFunding: 'NIH funding' } as const)[source];
}
