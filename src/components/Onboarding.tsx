import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronLeft, ChevronRight, GraduationCap } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SectionLabel } from '@/components/ui/metric-card';
import { Progress, ProgressLabel, ProgressValue } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { Textarea } from '@/components/ui/textarea';
import { ThemeToggle } from './ThemeToggle';
import { CAREER_GOAL_OPTIONS, getPreferencePreset, INTEREST_TAGS, METHOD_GROUPS, PREFERENCE_PRESETS, TARGET_DISCIPLINES } from '@/lib/profile-config';
import { getCountryLabel, normalizePreferredCountries, SUPPORTED_COUNTRIES, type SupportedCountryCode } from '@/lib/countries';
import type { MatchDimensionKey, PreferencePresetId, StudentProfile } from '@/types';

const WEIGHT_COPY: Record<MatchDimensionKey, { label: string; description: string }> = {
  topic: {
    label: 'Topic overlap',
    description: 'How closely the researcher’s public work maps to your stated interests.',
  },
  methods: {
    label: 'Methods fit',
    description: 'How much their visible methods line up with how you want to work.',
  },
  trajectory: {
    label: 'Research trajectory',
    description: 'Whether their recent work suggests a program moving in the direction you want.',
  },
  activity: {
    label: 'Activity',
    description: 'A public signal based on recent publication activity, not quality alone.',
  },
  network: {
    label: 'Network',
    description: 'A public signal based on visible co-authorship and venue spread.',
  },
  mentorship: {
    label: 'Advising evidence',
    description: 'Public advising/activity signals from lab visibility, profile richness, and academic activity. This does not measure mentorship quality directly.',
  },
  careerAlignment: {
    label: 'Career alignment',
    description: 'A heuristic guess about how well the visible profile supports your long-term path.',
  },
};

export function Onboarding({
  onComplete,
  initialData,
}: {
  onComplete: (profile: StudentProfile) => void;
  initialData: StudentProfile | null;
}) {
  const [step, setStep] = useState(1);
  const stepHeadingRef = useRef<HTMLHeadingElement>(null);
  const [profile, setProfile] = useState<StudentProfile>(
    initialData
      ? {
          ...initialData,
          interestTags: initialData.interestTags ?? [],
          preferencePreset: initialData.preferencePreset ?? 'balanced',
          preferredCountries: normalizePreferredCountries(initialData.preferredCountries),
        }
      : {
          id: crypto.randomUUID(),
          name: '',
          field: '',
          researchInterests: '',
          methods: [],
          interestTags: [],
          preferencePreset: 'balanced',
          preferredCountries: [],
          careerGoal: 'Academic',
          preferences: getPreferencePreset('balanced').weights,
        },
  );

  const totalWeight = useMemo(
    () => (Object.values(profile.preferences) as number[]).reduce((total, weight) => total + weight, 0),
    [profile.preferences],
  );

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
    stepHeadingRef.current?.focus({ preventScroll: true });
  }, [step]);

  const next = () => setStep((current) => current + 1);
  const previous = () => setStep((current) => current - 1);

  const toggleCountry = (countryCode: SupportedCountryCode) => {
    setProfile((current) => ({
      ...current,
      preferredCountries: current.preferredCountries.includes(countryCode)
        ? current.preferredCountries.filter((code) => code !== countryCode)
        : [...current.preferredCountries, countryCode],
    }));
  };

  const toggleInterestTag = (tag: string) => {
    setProfile((current) => ({
      ...current,
      interestTags: current.interestTags?.includes(tag)
        ? current.interestTags.filter((entry) => entry !== tag)
        : [...(current.interestTags ?? []), tag],
    }));
  };

  const toggleMethod = (method: string) => {
    setProfile((current) => ({
      ...current,
      methods: current.methods.includes(method)
        ? current.methods.filter((entry) => entry !== method)
        : [...current.methods, method],
    }));
  };

  const applyPreset = (presetId: PreferencePresetId) => {
    const preset = getPreferencePreset(presetId);
    setProfile((current) => ({
      ...current,
      preferencePreset: presetId,
      preferences: { ...preset.weights },
    }));
  };

  const updateWeight = (key: keyof StudentProfile['preferences'], value: number) => {
    setProfile((current) => ({
      ...current,
      preferencePreset: 'custom',
      preferences: {
        ...current.preferences,
        [key]: value,
      },
    }));
  };

  return (
    <div className="mf-shell min-h-screen px-4 py-8 lg:px-6 lg:py-10">
      <div className="mx-auto max-w-6xl">
      <div className="mb-10 flex items-center justify-between">
        <div className="flex items-center gap-3 text-xl font-bold">
          <div className="flex size-10 items-center justify-center rounded-2xl border border-accent/25 bg-accent/10 text-accent">
            <GraduationCap className="size-5" />
          </div>
          <div>
            <SectionLabel>Profile Setup</SectionLabel>
            <span>MentorFit</span>
          </div>
        </div>
        <ThemeToggle />
      </div>

      <div className="grid gap-10 lg:grid-cols-[1.4fr_0.8fr]">
        <div className="mf-panel-strong rounded-[30px] p-5 lg:p-7">
          <div className="mb-8">
            <div className="mb-4 flex gap-2">
              {[1, 2, 3].map((index) => (
                <div key={index} className={`h-1 flex-1 rounded-full transition-colors ${index <= step ? 'bg-accent' : 'bg-border'}`} />
              ))}
            </div>
            <SectionLabel muted>Step 0{step} of 03</SectionLabel>
          </div>

          <AnimatePresence mode="wait">
            {step === 1 ? (
              <motion.div
                key="identity"
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                className="space-y-8"
              >
                <div>
                  <h1 ref={stepHeadingRef} tabIndex={-1} className="text-4xl font-bold tracking-tight outline-none">Frame your search.</h1>
                  <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
                    Start with the broad context MentorFit should optimize for: your discipline, career direction, and any country constraints on the search space.
                  </p>
                </div>

                <section className="grid gap-5 md:grid-cols-2">
                  <Field label="Name">
                    <Input
                      value={profile.name}
                      aria-label="Name"
                      onChange={(event) => setProfile((current) => ({ ...current, name: event.target.value }))}
                      placeholder="Alex Chen"
                    className="h-11 rounded-xl bg-background/55"
                    />
                  </Field>
                  <Field label="Target field or discipline">
                    <Select
                      value={profile.field}
                      onValueChange={(value) => setProfile((current) => ({ ...current, field: value }))}
                    >
                      <SelectTrigger aria-label="Target field or discipline" className="h-11 w-full rounded-xl bg-background/55">
                        <SelectValue placeholder="Select a discipline" />
                      </SelectTrigger>
                      <SelectContent align="start" className="max-h-72">
                        {TARGET_DISCIPLINES.map((discipline) => (
                          <SelectItem key={discipline} value={discipline}>
                            {discipline}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                </section>

                <section>
                  <Field label="Career goal" description="Choose the direction you want the ranking to respect most.">
                    <div className="grid gap-3 md:grid-cols-2">
                      {CAREER_GOAL_OPTIONS.map((option) => (
                        <button
                          key={option.id}
                          type="button"
                          aria-pressed={profile.careerGoal === option.id}
                          onClick={() => setProfile((current) => ({ ...current, careerGoal: option.id }))}
                          className={`mf-card-hover rounded-2xl border p-4 text-left transition-colors ${
                            profile.careerGoal === option.id
                              ? 'border-accent bg-accent/5'
                              : 'border-border bg-background/45 hover:border-accent/40'
                          }`}
                        >
                          <p className="text-sm font-semibold">{option.title}</p>
                          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{option.description}</p>
                        </button>
                      ))}
                    </div>
                  </Field>
                </section>

                <section>
                  <Field
                    label="Preferred countries"
                    description="Optional. MentorFit will only discover researchers in these countries if you select them."
                  >
                    <div className="flex flex-wrap gap-2">
                      {SUPPORTED_COUNTRIES.map((country) => (
                        <Badge
                          key={country.code}
                          render={<button type="button" />}
                          aria-pressed={profile.preferredCountries.includes(country.code)}
                          aria-label={`${country.label} country filter`}
                          variant={profile.preferredCountries.includes(country.code) ? 'default' : 'outline'}
                          className={`min-h-11 cursor-pointer rounded-full px-4 py-2 text-xs transition-colors ${profile.preferredCountries.includes(country.code) ? 'bg-accent hover:bg-accent/90' : 'bg-background/35 hover:border-accent/40'}`}
                          onClick={() => toggleCountry(country.code)}
                        >
                          {country.shortLabel}
                        </Badge>
                      ))}
                    </div>
                    <p className="mt-3 text-xs text-muted-foreground">
                      {profile.preferredCountries.length > 0
                        ? `Discovery will focus on ${profile.preferredCountries.map((country) => getCountryLabel(country)).join(', ')}.`
                        : 'No country filter applied yet.'}
                    </p>
                  </Field>
                </section>

                <div className="flex justify-end">
                  <Button
                    onClick={next}
                    disabled={!profile.name.trim() || !profile.field.trim()}
                    className="h-11 rounded-xl px-6 font-semibold"
                  >
                    Continue
                    <ChevronRight className="ml-2 size-4" />
                  </Button>
                </div>
              </motion.div>
            ) : null}

            {step === 2 ? (
              <motion.div
                key="research"
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                className="space-y-8"
              >
                <div>
                  <h1 ref={stepHeadingRef} tabIndex={-1} className="text-4xl font-bold tracking-tight outline-none">Describe what you want to work on.</h1>
                  <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
                    Describe your research interests to get started. Focus tags and preferred methods are optional.
                  </p>
                </div>

                <section>
                  <Field label="Research focus tags (optional)" description="Add tags if you want to highlight specific research areas.">
                    <div className="flex flex-wrap gap-2">
                      {INTEREST_TAGS.map((tag) => (
                        <Badge
                          key={tag}
                          render={<button type="button" />}
                          aria-pressed={profile.interestTags?.includes(tag) ?? false}
                          variant={profile.interestTags?.includes(tag) ? 'default' : 'outline'}
                          className={`min-h-11 cursor-pointer rounded-full px-4 py-2 text-xs transition-colors ${profile.interestTags?.includes(tag) ? 'bg-accent hover:bg-accent/90' : 'bg-background/35 hover:border-accent/40'}`}
                          onClick={() => toggleInterestTag(tag)}
                        >
                          {tag}
                        </Badge>
                      ))}
                    </div>
                  </Field>
                </section>

                <section>
                  <Field
                    label="Research interests"
                    description="Required. Tell us about the questions, populations, or systems you want to study."
                  >
                    <Textarea
                      value={profile.researchInterests}
                      aria-label="Research interests"
                      onChange={(event) => setProfile((current) => ({ ...current, researchInterests: event.target.value }))}
                      className="min-h-[180px] rounded-2xl bg-background/55"
                      placeholder="I am interested in how people update value and risk beliefs during uncertain decision-making, especially when attention and affect shape the choice process..."
                    />
                  </Field>
                </section>

                <section>
                  <Field
                    label="Preferred methods (optional)"
                    description="Select any methods you want to use, or continue without a preference."
                  >
                    <div className="space-y-4">
                      <Badge
                        render={<button type="button" />}
                        aria-pressed={profile.methods.length === 0}
                        variant={profile.methods.length === 0 ? 'default' : 'outline'}
                        className="min-h-11 cursor-pointer rounded-full px-4 py-2 text-xs"
                        onClick={() => setProfile(current => ({ ...current, methods: [] }))}
                      >
                        No method preference
                      </Badge>
                      {METHOD_GROUPS.map((group) => (
                        <div key={group.label} className="mf-subpanel rounded-2xl p-4">
                          <div className="mb-3">
                            <p className="font-semibold">{group.label}</p>
                            <p className="mt-1 text-sm text-muted-foreground">{group.description}</p>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {group.methods.map((method) => (
                              <Badge
                                key={method}
                                render={<button type="button" />}
                                aria-pressed={profile.methods.includes(method)}
                                variant={profile.methods.includes(method) ? 'default' : 'outline'}
                                className={`min-h-11 cursor-pointer rounded-full px-4 py-2 text-xs transition-colors ${profile.methods.includes(method) ? 'bg-accent hover:bg-accent/90' : 'bg-background/35 hover:border-accent/40'}`}
                                onClick={() => toggleMethod(method)}
                              >
                                {method}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </Field>
                </section>

                {!profile.researchInterests.trim() && (
                  <p id="research-step-requirement" className="text-sm text-muted-foreground">
                    Enter your research interests above to continue. No tags or methods are required.
                  </p>
                )}
                <div className="flex items-center justify-between">
                  <Button variant="outline" onClick={previous} className="h-11 rounded-xl px-6">
                    <ChevronLeft className="mr-2 size-4" />
                    Back
                  </Button>
                  <Button
                    onClick={next}
                    disabled={!profile.researchInterests.trim()}
                    aria-describedby={!profile.researchInterests.trim() ? 'research-step-requirement' : undefined}
                    className="h-11 rounded-xl px-6 font-semibold"
                  >
                    Continue
                    <ChevronRight className="ml-2 size-4" />
                  </Button>
                </div>
              </motion.div>
            ) : null}

            {step === 3 ? (
              <motion.div
                key="weights"
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                className="space-y-8"
              >
                <div>
                  <h1 ref={stepHeadingRef} tabIndex={-1} className="text-4xl font-bold tracking-tight outline-none">Set your ranking logic.</h1>
                  <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
                    Start with a sane preset, then fine-tune the weight sliders if you want a more opinionated profile. The total should stay at 100%.
                  </p>
                </div>

                <section>
                  <Field label="Preference preset" description="A preset gives you a clean starting point before manual adjustment.">
                    <div className="grid gap-3 md:grid-cols-2">
                      {PREFERENCE_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          aria-pressed={profile.preferencePreset === preset.id}
                          onClick={() => applyPreset(preset.id)}
                          className={`mf-card-hover rounded-2xl border p-4 text-left transition-colors ${
                            profile.preferencePreset === preset.id
                              ? 'border-accent bg-accent/5'
                              : 'border-border bg-background/45 hover:border-accent/40'
                          }`}
                        >
                          <p className="text-sm font-semibold">{preset.label}</p>
                          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{preset.description}</p>
                        </button>
                      ))}
                    </div>
                  </Field>
                </section>

                <section className="space-y-5">
                  {(
                    [
                      ['topicOverlap', WEIGHT_COPY.topic],
                      ['methodsOverlap', WEIGHT_COPY.methods],
                      ['trajectory', WEIGHT_COPY.trajectory],
                      ['activity', WEIGHT_COPY.activity],
                      ['network', WEIGHT_COPY.network],
                      ['mentorship', WEIGHT_COPY.mentorship],
                      ['careerAlignment', WEIGHT_COPY.careerAlignment],
                    ] as const
                  ).map(([key, copy]) => (
                    <div key={key}>
                      <WeightSlider
                        label={copy.label}
                        description={copy.description}
                        value={profile.preferences[key]}
                        onChange={(value) => updateWeight(key, value)}
                      />
                    </div>
                  ))}
                </section>

                <section className="mf-subpanel rounded-2xl p-5">
                  <Progress value={Math.min(totalWeight, 100)}>
                    <ProgressLabel>Total allocation</ProgressLabel>
                    <ProgressValue>{() => `${totalWeight}%`}</ProgressValue>
                  </Progress>
                  <p className={`mt-3 text-xs ${totalWeight === 100 ? 'text-success' : 'text-destructive'}`}>
                    {totalWeight === 100
                      ? 'Your ranking profile is ready.'
                      : 'Adjust the sliders until the total reaches exactly 100%.'}
                  </p>
                </section>

                <div className="flex items-center justify-between">
                  <Button variant="outline" onClick={previous} className="h-11 rounded-xl px-6">
                    <ChevronLeft className="mr-2 size-4" />
                    Back
                  </Button>
                  <Button
                    onClick={() => onComplete(profile)}
                    disabled={totalWeight !== 100}
                    className="h-11 rounded-xl px-6 font-semibold"
                  >
                    Build Profile
                  </Button>
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>

        <aside className="mf-panel-strong space-y-5 rounded-[28px] p-6 lg:sticky lg:top-10 lg:h-fit">
          <div>
            <SectionLabel>Current Profile</SectionLabel>
            <h2 className="mt-3 text-2xl font-bold">{profile.name || 'Your research profile'}</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              MentorFit will treat this as your current research profile, not a permanent identity.
            </p>
          </div>

          <SummaryBlock label="Field" value={profile.field || 'Not set yet'} />
          <SummaryBlock label="Career goal" value={CAREER_GOAL_OPTIONS.find((option) => option.id === profile.careerGoal)?.title ?? profile.careerGoal} />
          <SummaryList label="Focus tags" values={profile.interestTags ?? []} emptyLabel="No focus tags yet" />
          <SummaryList label="Methods" values={profile.methods} emptyLabel="No method preference" />
          <SummaryList
            label="Countries"
            values={profile.preferredCountries.map((country) => getCountryLabel(country))}
            emptyLabel="No country filter"
          />
        </aside>
      </div>
      </div>
    </div>
  );
}

function Field({
  label,
  description,
  children,
}: {
  label: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-3">
      <div>
        <p className="text-sm font-semibold">{label}</p>
        {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {children}
    </div>
  );
}

function WeightSlider({
  label,
  description,
  value,
  onChange,
}: {
  label: string;
  description: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="mf-subpanel rounded-2xl p-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="font-semibold">{label}</p>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</p>
        </div>
        <span className="rounded-full bg-accent/10 px-3 py-1 text-xs font-bold text-accent">{value}%</span>
      </div>
      <Slider
        aria-label={`${label} weight`}
        value={value}
        onValueChange={(nextValue) => onChange(nextValue)}
        max={100}
        step={5}
        className="mt-5 [&_[role=slider]]:bg-accent"
      />
    </div>
  );
}

function SummaryBlock({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground">{label}</p>
      <p className="mt-2 text-sm leading-relaxed">{value}</p>
    </div>
  );
}

function SummaryList({
  label,
  values,
  emptyLabel,
}: {
  label: string;
  values: string[];
  emptyLabel: string;
}) {
  return (
    <div>
      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground">{label}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {values.length > 0 ? (
          values.map((value) => (
            <Badge key={value} variant="outline" className="rounded-full px-3 py-1 text-xs">
              {value}
            </Badge>
          ))
        ) : (
          <span className="text-sm text-muted-foreground">{emptyLabel}</span>
        )}
      </div>
    </div>
  );
}
