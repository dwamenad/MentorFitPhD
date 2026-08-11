import { discoverAcademicProfessors } from '../discovery';
import type { StudentProfile } from '../../src/types';

// Define standard popular student profiles to target for pre-indexing
export const POPULAR_PRECOMPUTE_PROFILES: StudentProfile[] = [
  {
    id: 'precompute-neuroscience',
    name: 'Neuroscience Precompute',
    field: 'Cognitive Neuroscience',
    researchInterests: 'memory consolidation, brain network activity, electroencephalography sleep patterns',
    methods: ['EEG', 'fMRI', 'Computational Modeling', 'Neuroimaging'],
    preferredCountries: ['US'],
    careerGoal: 'Academic',
    preferences: {
      topicOverlap: 5,
      methodsOverlap: 5,
      trajectory: 5,
      activity: 5,
      network: 5,
      mentorship: 5,
      careerAlignment: 5,
    },
  },
  {
    id: 'precompute-cs',
    name: 'CS Precompute',
    field: 'Computer Science',
    researchInterests: 'deep learning robustness, representation learning, reinforcement learning models',
    methods: ['Machine Learning', 'Computational Modeling'],
    preferredCountries: ['US', 'FR'],
    careerGoal: 'Industry',
    preferences: {
      topicOverlap: 5,
      methodsOverlap: 5,
      trajectory: 5,
      activity: 5,
      network: 5,
      mentorship: 5,
      careerAlignment: 5,
    },
  },
  {
    id: 'precompute-policy',
    name: 'Policy Precompute',
    field: 'Public Policy',
    researchInterests: 'program evaluation, implementation fidelity, education policy, social inequality',
    methods: ['Qualitative Interviews', 'Survey Methods', 'Longitudinal Analysis', 'RCTs'],
    preferredCountries: ['US', 'CA', 'GB'],
    careerGoal: 'Policy',
    preferences: {
      topicOverlap: 5,
      methodsOverlap: 5,
      trajectory: 5,
      activity: 5,
      network: 5,
      mentorship: 5,
      careerAlignment: 5,
    },
  },
  {
    id: 'precompute-bioinformatics',
    name: 'Bioinformatics Precompute',
    field: 'Bioinformatics',
    researchInterests: 'genomics sequence analysis, evolutionary pathways, protein structure prediction',
    methods: ['Computational Modeling', 'Machine Learning', 'Longitudinal Analysis'],
    preferredCountries: ['US'],
    careerGoal: 'Academic',
    preferences: {
      topicOverlap: 5,
      methodsOverlap: 5,
      trajectory: 5,
      activity: 5,
      network: 5,
      mentorship: 5,
      careerAlignment: 5,
    },
  },
  {
    id: 'precompute-clinical-psych',
    name: 'Clinical Psych Precompute',
    field: 'Clinical Psychology',
    researchInterests: 'cognitive behavioral therapy outcomes, randomized control trials for anxiety, patient surveys',
    methods: ['RCTs', 'Survey Methods', 'Qualitative Interviews'],
    preferredCountries: ['US', 'CA'],
    careerGoal: 'Other',
    preferences: {
      topicOverlap: 5,
      methodsOverlap: 5,
      trajectory: 5,
      activity: 5,
      network: 5,
      mentorship: 5,
      careerAlignment: 5,
    },
  }
];

export interface PrecomputeResult {
  profileId: string;
  field: string;
  success: boolean;
  professorCount: number;
  error?: string;
}

let isJobRunning = false;

export async function runPrecomputeIndex(onProgress?: (msg: string) => void): Promise<PrecomputeResult[]> {
  if (isJobRunning) {
    onProgress?.('A precompute indexing job is already running.');
    throw new Error('PRECOMPUTE_ALREADY_RUNNING');
  }

  isJobRunning = true;
  const results: PrecomputeResult[] = [];
  onProgress?.(`Starting precompute indexing for ${POPULAR_PRECOMPUTE_PROFILES.length} popular academic profiles...`);

  try {
    for (const [index, profile] of POPULAR_PRECOMPUTE_PROFILES.entries()) {
      onProgress?.(`[${index + 1}/${POPULAR_PRECOMPUTE_PROFILES.length}] Precomputing index for "${profile.field}"...`);

      try {
        const start = Date.now();
        const { professors } = await discoverAcademicProfessors(profile);
        const durationMs = Date.now() - start;

        onProgress?.(`  -> Success! Discovered and cached ${professors.length} professors in ${durationMs}ms.`);
        results.push({
          profileId: profile.id,
          field: profile.field,
          success: true,
          professorCount: professors.length,
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unknown error';
        onProgress?.(`  -> Failed: ${message}`);
        results.push({
          profileId: profile.id,
          field: profile.field,
          success: false,
          professorCount: 0,
          error: message,
        });
      }

      // Respectfully space out calls to external academic services (OpenAlex)
      if (index < POPULAR_PRECOMPUTE_PROFILES.length - 1) {
        onProgress?.('Waiting 2 seconds to politely space out API calls...');
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
    }
  } finally {
    isJobRunning = false;
  }

  onProgress?.('Precompute indexing job completed.');
  return results;
}

export function startPrecomputeScheduler() {
  // Start indexing automatically in the background with a 5 second initial delay
  setTimeout(() => {
    runPrecomputeIndex((msg) => {
      console.log(`[Background Indexer] ${msg}`);
    }).catch((err) => {
      if (err.message !== 'PRECOMPUTE_ALREADY_RUNNING') {
        console.error('[Background Indexer] Job failed:', err);
      }
    });
  }, 5000);
}
