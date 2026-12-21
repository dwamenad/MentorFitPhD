import { recordUsage } from '@/lib/usage';
import { fetchAwards } from '@/lib/api';
import { useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { SectionLabel } from '@/components/ui/metric-card';
import type { AwardResult } from '@/lib/award-records';
import type { Professor } from '@/types';

const sources = { nih: 'NIH RePORTER', nsf: 'NSF Award Search' } as const;

export function AdvisorAwards({ professor, onUpdate }: { professor: Professor; onUpdate: (changes: Partial<Professor>) => void }) {
  const { fullName, institution, profileOrigin, countryCode } = professor;
  const [results, setResults] = useState<AwardResult[] | null>(professor.awardRecords ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);

  if (professor.claims?.some(c => c.conflict) || professor.identityResolution?.possibleDuplicateIds?.length)
    return <p>Resolve conflicting affiliations or identities before attributing awards.</p>;
  if ((profileOrigin !== 'discovery' && !professor.directory && !professor.identityResolution?.identifiers.openAlexId) || (countryCode && countryCode.toUpperCase() !== 'US') ||
    !institution || /^(unknown|unaffiliated|not (available|listed|verified)|independent)/i.test(institution)) return <p>US award lookup needs a discovered researcher and a known US institution. Check the institution’s public project records.</p>;

  async function loadAwards() {
    if (active.current) return;
    recordUsage('fundingOpened');
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setError(false);
    try {
      const data = await fetchAwards(fullName, institution, controller.signal, Boolean(results || error));
      if (data.sources?.length !== 2) throw new Error('Award sources missing');
      if (!controller.signal.aborted) {
        setResults(data.sources);
        onUpdate({ awardRecords: data.sources });
      }
    } catch {
      if (!controller.signal.aborted) setError(true);
    } finally {
      if (active.current === controller) active.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return (
    <section aria-label="Public research awards" className="space-y-3 rounded-2xl border border-border bg-background/45 p-4">
      <SectionLabel muted>Public research awards</SectionLabel>
      <p className="text-sm leading-relaxed text-muted-foreground">
        Recent NIH RePORTER and NSF records matched by name and listed institution. Awards do not confirm student funding or recruiting.
      </p>
      <div role="status" className="space-y-3" aria-busy={busy}>
        {busy && <p className="text-sm">Checking public award records…</p>}
        {error && <p className="text-sm">Awards couldn’t be checked right now.</p>}
        {results?.map(result => (
          <div key={result.source} className="space-y-2">
            <p className="text-sm font-semibold">{sources[result.source]}</p>
            {result.checkedAt && <p className="text-xs">Last checked {new Date(result.checkedAt).toLocaleString()}</p>}
            {result.partial && <p>Partial results · provider page limit reached.</p>}
            {result.status === 'ambiguous' && <p className="text-sm text-muted-foreground">Possible matches found, but not attributed because identity was unclear.</p>}
            {result.status === 'unavailable' && <p className="text-sm text-muted-foreground">Source temporarily unavailable.</p>}
            {result.status === 'no-match' && <p className="text-sm text-muted-foreground">No recent records matched this name and institution. This does not mean no funding.</p>}
            {result.awards.length > 0 && <ul className="space-y-2">{result.awards.map(award => (
              <li key={award.id} className="rounded-xl border border-border p-3 text-sm">
                <a href={award.url} target="_blank" rel="noreferrer" className="font-semibold text-accent underline decoration-accent/40 underline-offset-4">{award.title}</a>
                <p className="mt-1 text-xs text-muted-foreground">{award.role} · {award.institution} · {award.id}</p>
                {(award.startDate || award.endDate) && <p className="mt-1 text-xs text-muted-foreground">
                  {award.startDate ? `Project starts ${displayDate(award.startDate)}` : ''}{award.startDate && award.endDate ? ' · ' : ''}{award.endDate ? `Project ends ${displayDate(award.endDate)}` : ''}
                </p>}
                <p className="text-xs">{projectPeriod(award.startDate, award.endDate)}</p>
                {(award.budgetStart || award.budgetEnd) && <p className="text-xs">Budget period · {award.budgetStart || 'unknown'} to {award.budgetEnd || 'unknown'}</p>}
                {award.amountUSD != null && <p className="text-xs">
                  {result.source === 'nih' ? 'Reported award ' + (award.fiscalYear ? 'FY ' + award.fiscalYear : '') : 'Estimated project total'} · {award.amountUSD.toLocaleString('en-US', { style: 'currency', currency: 'USD' })}
                </p>}
              </li>
            ))}</ul>}
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">Project amounts do not indicate money available to the PI or a student.</p>
      <Button variant="outline" disabled={busy} onClick={() => void loadAwards()}>
          {error || results?.some(r => r.status === 'unavailable') ? 'Retry award lookup' : results ? 'Refresh awards' : 'Check public awards'}
        </Button>
    </section>
  );
}

function projectPeriod(start: string | null, end: string | null) {
  const today = new Date().toISOString().slice(0, 10);
  if (end && end < today) return 'Project period ended';
  if (start && start > today) return 'Future project period';
  return start && end ? 'Within listed project dates' : 'Project status unknown';
}

function displayDate(date: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
}
