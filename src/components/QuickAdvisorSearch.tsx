import { useRef, useState, type FormEvent } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SUPPORTED_COUNTRIES, isSupportedCountryCode, type SupportedCountryCode } from '@/lib/countries';
import { ANY_DISCIPLINE, getPreferencePreset } from '@/lib/profile-config';
import type { StudentProfile } from '@/types';

function guestProfile(researchInterests: string, country: SupportedCountryCode | '', example: boolean): StudentProfile {
  return {
    id: crypto.randomUUID(),
    name: example ? 'Example search' : 'Guest researcher',
    field: example ? 'Psychology' : ANY_DISCIPLINE,
    researchInterests,
    methods: example ? ['fMRI', 'Computational Modeling'] : [],
    interestTags: example ? ['Decision-making', 'Social cognition'] : [],
    careerGoal: 'Other',
    preferredCountries: country ? [country] : [],
    preferencePreset: 'balanced',
    preferences: { ...getPreferencePreset('balanced').weights },
  };
}

export function QuickAdvisorSearch({ onSearch, onAdvanced }: {
  onSearch: (profile: StudentProfile) => void;
  onAdvanced: () => void;
}) {
  const [topic, setTopic] = useState('');
  const [country, setCountry] = useState<SupportedCountryCode | ''>('');
  const [error, setError] = useState('');
  const topicRef = useRef<HTMLTextAreaElement>(null);
  const submitted = useRef(false);

  function start(profile: StudentProfile) {
    if (submitted.current) return;
    submitted.current = true;
    onSearch(profile);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (topic.trim().length < 12) {
      setError('Add a few words about the topic, population, or method you want to study.');
      topicRef.current?.focus();
      return;
    }
    start(guestProfile(topic.trim(), country, false));
  }

  return (
    <form onSubmit={submit} noValidate aria-label="Quick advisor search" className="rounded-2xl border border-border bg-card p-4 text-left text-card-foreground shadow-xl sm:p-6">
      <label htmlFor="quick-search-topic" className="block text-sm font-semibold">What do you want to study?</label>
      <p id="quick-search-hint" className="mt-1 text-xs leading-relaxed text-muted-foreground">A sentence or a few keywords are enough. Keep personal details out of the search.</p>
      <textarea id="quick-search-topic" name="topic" ref={topicRef} value={topic} rows={2} maxLength={800} required
        placeholder="e.g. How people learn to trust others, using fMRI"
        aria-invalid={!!error} aria-describedby={`quick-search-hint${error ? ' quick-search-error' : ''}`}
        onChange={event => { setTopic(event.target.value); if (error) setError(''); }}
        className="mt-2 block min-h-20 w-full resize-y rounded-xl border border-input bg-background p-3 text-base outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-accent"
      />
      {error ? <p id="quick-search-error" role="alert" className="mt-2 text-sm font-medium text-destructive">{error}</p> : null}
      <div className="mt-3 flex flex-col items-stretch gap-3 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1">
          <label htmlFor="quick-search-country" className="block text-xs font-semibold">Country <span className="font-normal text-muted-foreground">(optional)</span></label>
          <select id="quick-search-country" name="country" value={country} onChange={event => {
            const value = event.target.value;
            setCountry(isSupportedCountryCode(value) ? value : '');
          }} className="mt-1 min-h-11 w-full rounded-lg border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-accent">
            <option value="">Any available country</option>
            {SUPPORTED_COUNTRIES.map(({ code, label }) => <option key={code} value={code}>{label}</option>)}
          </select>
        </div>
        <Button type="submit" className="min-h-11 bg-accent px-5 font-bold text-accent-foreground hover:bg-accent/90">
          <Search aria-hidden="true" className="size-4" /> Find advisors
        </Button>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4">
        <button type="button" onClick={() => start(guestProfile('social decision-making, trust, and computational neuroimaging', '', true))}
          className="inline-flex min-h-11 items-center gap-1.5 rounded px-1 text-sm font-semibold text-accent hover:underline focus-visible:outline-2 focus-visible:outline-accent">
          Try an example <ArrowRight aria-hidden="true" className="size-3.5" />
        </button>
        <button type="button" onClick={onAdvanced} className="min-h-11 rounded px-1 text-xs font-medium text-muted-foreground underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-accent">Advanced setup</button>
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">No account required. Fine-tune your field, methods and weights after you see results.</p>
    </form>
  );
}
