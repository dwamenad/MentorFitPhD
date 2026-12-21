import type { CareerGoal, PreferencePresetId, StudentProfile } from '../types.js';

export const INTEREST_TAGS = [
  'Decision-making',
  'Social cognition',
  'Neuroimaging',
  'Reward',
  'Memory',
  'Attention',
  'Mental health',
  'Affective science',
  'Policy evaluation',
  'Behavior change',
  'Computational modeling',
  'Machine learning',
  'Public health',
  'Education',
  'Development',
  'Inequality',
] as const;

export const ANY_DISCIPLINE = 'Any discipline';

export const TARGET_DISCIPLINES = [
  ANY_DISCIPLINE,
  'Psychology',
  'Neuroscience',
  'Computational Psychiatry',
  'Molecular Pharmacology',
  'Computer Science',
  'Education',
  'Economics',
  'Political Science',
  'Sociology',
  'Anthropology',
  'Public Policy',
  'Education Policy',
  'Communication',
  'Criminology',
  'Social Work',
  'Public Health / Health Policy',
] as const;

export const METHOD_GROUPS = [
  {
    label: 'Experimental and Neural',
    description: 'Methods that directly measure neural or behavioral responses.',
    methods: ['fMRI', 'EEG', 'TMS', 'Neuroimaging', 'Animal Models'],
  },
  {
    label: 'Computational and Quantitative',
    description: 'Methods centered on modeling, inference, and large-scale data analysis.',
    methods: ['Computational Modeling', 'Machine Learning', 'Longitudinal Analysis', 'Social Network Analysis'],
  },
  {
    label: 'Applied and Human Subjects',
    description: 'Methods grounded in fieldwork, intervention, or participant-centered research.',
    methods: ['Survey Methods', 'Qualitative Interviews', 'RCTs', 'Field Experiments'],
  },
] as const;

export const CAREER_GOAL_OPTIONS: Array<{
  id: CareerGoal;
  label: string;
  title: string;
  description: string;
}> = [
  {
    id: 'Academic',
    label: 'Academic',
    title: 'Faculty-track research',
    description: 'Best for students prioritizing publication momentum, collaboration networks, and advisor trajectory inside academia.',
  },
  {
    id: 'Industry',
    label: 'Industry',
    title: 'Industry research',
    description: 'Best for students who want methods strength, applied projects, and portable technical training.',
  },
  {
    id: 'Policy',
    label: 'Policy',
    title: 'Policy and public impact',
    description: 'Best for students who want questions with institutional relevance and public-facing outcomes.',
  },
  {
    id: 'Other',
    label: 'Other',
    title: 'Not sure yet',
    description: 'Best when you want a balanced fit signal without over-optimizing for one career outcome yet.',
  },
] as const;

export const PREFERENCE_PRESETS: Array<{
  id: PreferencePresetId;
  label: string;
  description: string;
  weights: StudentProfile['preferences'];
}> = [
  {
    id: 'balanced',
    label: 'Balanced',
    description: 'A general-purpose profile that balances topic, methods, and advisor trajectory.',
    weights: {
      topicOverlap: 25,
      methodsOverlap: 20,
      trajectory: 15,
      activity: 10,
      network: 10,
      mentorship: 10,
      careerAlignment: 10,
    },
  },
  {
    id: 'topic-first',
    label: 'Topic first',
    description: 'Give the most weight to overlap with your research question.',
    weights: { topicOverlap: 45, methodsOverlap: 15, trajectory: 10, activity: 10, network: 5, mentorship: 5, careerAlignment: 10 },
  },
  {
    id: 'methods-first',
    label: 'Methods First',
    description: 'Good when methodological alignment matters more than prestige or breadth.',
    weights: {
      topicOverlap: 15,
      methodsOverlap: 35,
      trajectory: 10,
      activity: 10,
      network: 5,
      mentorship: 10,
      careerAlignment: 15,
    },
  },
  {
    id: 'advisor-fit',
    label: 'Advisor Fit',
    description: 'Emphasizes public advising evidence, trajectory, and topic alignment over pure activity.',
    weights: {
      topicOverlap: 25,
      methodsOverlap: 15,
      trajectory: 20,
      activity: 5,
      network: 5,
      mentorship: 20,
      careerAlignment: 10,
    },
  },
  {
    id: 'career-focused',
    label: 'Career Focus',
    description: 'Emphasizes signals that may shape long-term path and research program direction.',
    weights: {
      topicOverlap: 20,
      methodsOverlap: 15,
      trajectory: 15,
      activity: 10,
      network: 10,
      mentorship: 10,
      careerAlignment: 20,
    },
  },
  {
    id: 'custom',
    label: 'Custom',
    description: 'Adjust every weight manually.',
    weights: {
      topicOverlap: 30,
      methodsOverlap: 20,
      trajectory: 15,
      activity: 10,
      network: 10,
      mentorship: 10,
      careerAlignment: 5,
    },
  },
] as const;

export function getPreferencePreset(id: PreferencePresetId | undefined) {
  return PREFERENCE_PRESETS.find((preset) => preset.id === id) ?? PREFERENCE_PRESETS[0];
}


// Largest remainders preserve the chosen proportions and break ties in preset order.
export function normalizeWeights(input: StudentProfile['preferences']) {
  const defaults = getPreferencePreset('balanced').weights;
  const keys = Object.keys(defaults) as (keyof typeof defaults)[];
  const total = keys.reduce((sum, key) => sum + input[key], 0);
  if (!total) return { ...defaults };
  const shares = keys.map(key => ({ key, exact: 100 * input[key] / total }));
  const weights = { ...input };
  for (const { key, exact } of shares) weights[key] = Math.floor(exact);
  const remaining = 100 - keys.reduce((sum, key) => sum + weights[key], 0);
  shares.sort((a, b) => (b.exact % 1) - (a.exact % 1));
  for (const { key } of shares.slice(0, remaining)) weights[key]++;
  return weights;
}
