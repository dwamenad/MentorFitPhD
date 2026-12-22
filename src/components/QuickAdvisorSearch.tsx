import { recordUsage } from '@/lib/usage';
import { useRef, useState, type FormEvent } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import { DiscoverySearch } from './DiscoverySearch';
import { SUPPORTED_COUNTRIES, isSupportedCountryCode, type SupportedCountryCode } from '@/lib/countries';
import { ANY_DISCIPLINE, getPreferencePreset } from '@/lib/profile-config';
import type { StudentProfile } from '@/types';

export function guestProfile(researchInterests: string, country: SupportedCountryCode | '', example: boolean): StudentProfile {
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

export function QuickAdvisorSearch({ onSearch, onAdvanced, onAdvisor }: {
  onAdvisor?:import('./FacultyDirectory').AdvisorAction;
  onSearch: (profile: StudentProfile) => void;
  onAdvanced: () => void;
}) {
  const [topic, setTopic] = useState('');
  const [country, setCountry] = useState<SupportedCountryCode | ''>('');
  const [error, setError] = useState('');

  const submitted = useRef(false);

  function start(profile: StudentProfile) {
    if (submitted.current) return;
    submitted.current = true;
    recordUsage('onboardingStarted');
    onSearch(profile);
  }

  function submit() {
    if (topic.trim().length < 2) {
      setError('Add a few words about the topic, population, or method you want to study.');
      document.getElementById('quick-search-topic')?.focus();
      return;
    }
    start(guestProfile(topic.trim(), country, false));
  }

  return (
    <form onSubmit={e=>{e.preventDefault();submit()}} noValidate aria-label="Quick advisor search" className="max-w-xl text-left">
      <label htmlFor="quick-search-topic" className="mb-2 block text-sm font-semibold">What or who are you looking for?</label>
      <DiscoverySearch value={topic} setValue={v=>{setTopic(v);setError('')}} landing country={country} onAdvisor={onAdvisor} onTopic={submit}/>
      <p className="mt-1 text-xs text-muted-foreground">Search topics, people, universities or departments. Use public terms only.</p>
      {error ? <p id="quick-search-error" role="alert" className="mt-2 text-sm font-medium text-destructive">{error}</p> : null}
      <div className="mt-3 flex flex-col items-stretch gap-3 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1">
          <label htmlFor="quick-search-country" className="block text-xs font-semibold">Country <span className="font-normal text-muted-foreground">(optional)</span></label>
          <select id="quick-search-country" name="country" value={country} onChange={event => {
            const value = event.target.value;
            setCountry(isSupportedCountryCode(value) ? value : '');
          }} className="mt-1 min-h-11 w-full rounded-lg border border-input bg-card px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-accent">
            <option value="">Any available country</option>
            {SUPPORTED_COUNTRIES.map(({ code, label }) => <option key={code} value={code}>{label}</option>)}
          </select>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4">
        <button type="button" onClick={() => start(guestProfile('social decision-making, trust, and computational neuroimaging', '', true))}
          className="inline-flex min-h-11 items-center gap-1.5 rounded px-1 text-sm font-semibold text-accent hover:underline focus-visible:outline-2 focus-visible:outline-accent">
          Try an example <ArrowRight aria-hidden="true" className="size-3.5" />
        </button>
        <button type="button" onClick={onAdvanced} className="min-h-11 rounded px-1 text-xs font-medium text-muted-foreground underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-accent">Advanced setup</button>
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">No account required. Search terms go to public academic services.</p>
    </form>
  );
}
