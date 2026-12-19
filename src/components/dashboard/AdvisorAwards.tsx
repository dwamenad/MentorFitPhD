import { useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { SectionLabel } from '@/components/ui/metric-card';
import type { AwardResult } from '@/lib/award-records';
import type { Professor } from '@/types';

const sources = { nih: 'NIH RePORTER', nsf: 'NSF Award Search' } as const;

export function AdvisorAwards({ professor }: { professor: Professor }) {
  const { fullName, institution, profileOrigin, countryCode } = professor;
  const [results, setResults] = useState<AwardResult[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);

  if (profileOrigin !== 'discovery' || (countryCode && countryCode.toUpperCase() !== 'US') ||
    !institution || /^(unknown|unaffiliated|not (available|listed|verified)|independent)/i.test(institution)) return null;

  async function loadAwards() {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setError(false);
    try {
      const response = await fetch('/api/advisor-awards', { method: 'POST', signal: controller.signal,
        headers: { 'content-type': 'application/json' }, body: JSON.stringify({ fullName, institution }) });
      if (!response.ok) throw new Error('Award lookup failed');
      const data = await response.json() as { sources?: AwardResult[] };
      if (data.sources?.length !== 2) throw new Error('Award sources missing');
      if (!controller.signal.aborted) setResults(data.sources);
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
            {result.status === 'ambiguous' && <p className="text-sm text-muted-foreground">Possible matches found, but not attributed because identity was unclear.</p>}
            {result.status === 'unavailable' && <p className="text-sm text-muted-foreground">Source temporarily unavailable.</p>}
            {result.status === 'no-match' && <p className="text-sm text-muted-foreground">No recent records matched this name and institution. This does not mean no funding.</p>}
            {result.awards.length > 0 && <ul className="space-y-2">{result.awards.map(award => (
              <li key={award.id} className="rounded-xl border border-border p-3 text-sm">
                <a href={award.url} target="_blank" rel="noreferrer" className="font-semibold text-accent underline decoration-accent/40 underline-offset-4">{award.title}</a>
                <p className="mt-1 text-xs text-muted-foreground">{award.role} · {award.institution} · {award.id}</p>
                {(award.startDate || award.endDate) && <p className="mt-1 text-xs text-muted-foreground">
                  {award.startDate ? `Starts ${displayDate(award.startDate)}` : ''}{award.startDate && award.endDate ? ' · ' : ''}{award.endDate ? `Ends ${displayDate(award.endDate)}` : ''}
                </p>}
              </li>
            ))}</ul>}
          </div>
        ))}
      </div>
      {(!results || error || results.some(r => r.status === 'unavailable')) && (
        <Button variant="outline" disabled={busy} onClick={() => void loadAwards()}>
          {error || results ? 'Retry award lookup' : 'Check public awards'}
        </Button>
      )}
    </section>
  );
}

function displayDate(date: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
}
