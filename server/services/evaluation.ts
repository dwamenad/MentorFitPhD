import type { StudentProfile, Professor, MatchResult } from '../../src/types';
import { computeMatch } from '../../src/lib/mentor-engine';

// Define fixture student profiles
export const FIXTURE_STUDENT_PROFILES: StudentProfile[] = [
  {
    id: 'neuroscience-student',
    name: 'Alex Carter',
    field: 'Cognitive Neuroscience',
    researchInterests: 'memory consolidation, brain network activity, electroencephalography sleep patterns',
    methods: ['EEG', 'fMRI', 'Computational Modeling', 'Neuroimaging'],
    interestTags: ['memory', 'sleep', 'networks', 'brain'],
    careerGoal: 'Academic',
    preferredCountries: ['US'],
    preferencePreset: 'balanced',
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
    id: 'ml-student',
    name: 'Jordan Lee',
    field: 'Computer Science',
    researchInterests: 'deep learning robustness, representation learning, reinforcement learning models',
    methods: ['Machine Learning', 'Computational Modeling'],
    interestTags: ['deep-learning', 'robustness', 'neural-networks'],
    careerGoal: 'Industry',
    preferredCountries: ['US', 'FR'],
    preferencePreset: 'balanced',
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
    id: 'policy-student',
    name: 'Taylor Smith',
    field: 'Public Policy',
    researchInterests: 'program evaluation, implementation fidelity, education policy, social inequality',
    methods: ['Qualitative Interviews', 'Survey Methods', 'Longitudinal Analysis', 'RCTs'],
    interestTags: ['policy', 'education', 'equity', 'evaluation'],
    careerGoal: 'Policy',
    preferredCountries: ['US', 'CA', 'GB'],
    preferencePreset: 'balanced',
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
];

// Define candidate professors representing stronger/weaker matches
export const FIXTURE_PROFESSORS: Professor[] = [
  {
    id: 'strong-neuro',
    fullName: 'Dr. Evelyn Martinez',
    institution: 'Harvard University',
    department: 'Psychology and Neuroscience',
    profileOrigin: 'discovery',
    sourceType: 'Faculty Page',
    sourceConfidence: 0.9,
    sourceSummary: 'Discovered from ORCID and Harvard Faculty page.',
    sourceFetched: true,
    highlights: ['Runs a cross-disciplinary sleep and memory network lab.', 'Frequently mentors EEG studies.'],
    urls: {},
    bio: 'Dr. Evelyn Martinez studies how sleep-dependent memory consolidation is encoded in neural circuits using EEG, functional MRI (fMRI), and computational modeling of brain networks.',
    publications: [
      {
        id: 'pub-neuro-1',
        title: 'Neural encoding and memory consolidation during sleep: a functional magnetic resonance study',
        year: 2025,
        venue: 'Nature Human Behaviour',
        keywords: ['sleep', 'memory consolidation', 'neural encoding', 'fmri'],
        methods: ['fMRI', 'EEG', 'Neuroimaging'],
        coauthors: ['J. Kim', 'L. Thompson'],
      },
      {
        id: 'pub-neuro-2',
        title: 'Computational modeling of memory systems using electroencephalography network analyses',
        year: 2024,
        venue: 'Journal of Cognitive Neuroscience',
        keywords: ['memory', 'electroencephalography', 'brain networks', 'computational modeling'],
        methods: ['EEG', 'Computational Modeling'],
        coauthors: ['A. Rivera', 'M. Patel'],
      },
      {
        id: 'pub-neuro-3',
        title: 'Sleep-dependent learning of motor tasks and cognitive flexibility',
        year: 2023,
        venue: 'Neuron',
        keywords: ['sleep', 'learning', 'cognitive flexibility'],
        methods: ['EEG'],
        coauthors: ['S. Nguyen'],
      },
    ],
  },
  {
    id: 'strong-ml',
    fullName: 'Dr. Kenji Tanaka',
    institution: 'Stanford University',
    department: 'Computer Science',
    profileOrigin: 'discovery',
    sourceType: 'Personal Website',
    sourceConfidence: 0.85,
    sourceSummary: 'Discovered from OpenAlex and Stanford CS website.',
    sourceFetched: true,
    highlights: ['Publishes frequently with student co-authors on representation learning.', 'Supports robust ML development.'],
    urls: {},
    bio: 'Dr. Kenji Tanaka builds robust machine learning systems, with a particular focus on representation learning, deep learning generalization, and neural networks stability under distribution shifts.',
    publications: [
      {
        id: 'pub-ml-1',
        title: 'Robust representation learning and generalization in deep neural networks',
        year: 2025,
        venue: 'NeurIPS',
        keywords: ['robustness', 'representation learning', 'deep learning', 'neural networks'],
        methods: ['Machine Learning', 'Computational Modeling'],
        coauthors: ['R. Brooks', 'M. Patel'],
      },
      {
        id: 'pub-ml-2',
        title: 'Reinforcement learning models under adversarial constraints',
        year: 2024,
        venue: 'ICML',
        keywords: ['reinforcement learning', 'robustness', 'models'],
        methods: ['Machine Learning', 'Computational Modeling'],
        coauthors: ['C. Hassan', 'J. Kim'],
      },
    ],
  },
  {
    id: 'strong-policy',
    fullName: 'Dr. Sarah Jenkins',
    institution: 'University of Oxford',
    department: 'Public Policy',
    profileOrigin: 'discovery',
    sourceType: 'Lab Page',
    sourceConfidence: 0.88,
    sourceSummary: 'Discovered from ORCID and Oxford Policy center.',
    sourceFetched: true,
    highlights: ['Advises projects combining public policy partnerships with RCT evaluation.', 'Mixed qualitative and quantitative methods expert.'],
    urls: {},
    bio: 'Dr. Sarah Jenkins evaluates public education policy and social inequality interventions. She runs large-scale RCTs, field experiments, and qualitative interviews with educators and school administrators.',
    publications: [
      {
        id: 'pub-pol-1',
        title: 'Program evaluation and implementation fidelity in secondary education: a mixed-methods randomized trial',
        year: 2025,
        venue: 'Journal of Policy Analysis and Management',
        keywords: ['program evaluation', 'implementation fidelity', 'education policy', 'randomized trial'],
        methods: ['RCTs', 'Qualitative Interviews', 'Survey Methods'],
        coauthors: ['L. Thompson', 'A. Rivera'],
      },
      {
        id: 'pub-pol-2',
        title: 'Social mobility pathways and equity outcomes: longitudinal analysis of educational spillovers',
        year: 2024,
        venue: 'World Development',
        keywords: ['social mobility', 'equity', 'longitudinal analysis', 'educational spillovers'],
        methods: ['Longitudinal Analysis', 'Survey Methods'],
        coauthors: ['S. Nguyen'],
      },
    ],
  },
  {
    id: 'weak-distractor',
    fullName: 'Dr. Richard Vance',
    institution: 'University of Chicago',
    department: 'Molecular Biology',
    profileOrigin: 'discovery',
    sourceType: 'Personal Website',
    sourceConfidence: 0.7,
    sourceSummary: 'Discovered from OpenAlex.',
    sourceFetched: false,
    highlights: ['Specializes in cellular modeling.'],
    urls: {},
    bio: 'Dr. Richard Vance studies tumor progression and genomics regulation in cellular structures. He is interested in protein signaling pathways and cancer treatment response in rodent animal models.',
    publications: [
      {
        id: 'pub-bio-1',
        title: 'Genomic regulation of tumor progression and cellular signaling',
        year: 2024,
        venue: 'Cell',
        keywords: ['genomics', 'tumor progression', 'cellular signaling'],
        methods: ['Animal Models'],
        coauthors: ['A. Rivera'],
      },
    ],
  },
];

export interface EvaluationResult {
  studentId: string;
  studentName: string;
  expectedStrongMatchId: string;
  rankings: Array<{
    professorId: string;
    professorName: string;
    overallScore: number;
    rank: number;
    expectedStrength: 'strong' | 'weak';
  }>;
  mrr: number; // Mean Reciprocal Rank for the expected strong match
  passedSeparationCheck: boolean; // Topic score of strong match is at least 15 points higher than weak distractor
  passedRankCheck: boolean; // Expected strong match is ranked #1
}

export interface EvaluationReport {
  generatedAt: string;
  successRate: number; // Percentage of benchmarks where strong match was ranked #1
  averageMrr: number;
  allPassed: boolean;
  results: EvaluationResult[];
}

export function runEvaluationSuite(): EvaluationReport {
  const results: EvaluationResult[] = [];

  for (const student of FIXTURE_STUDENT_PROFILES) {
    let expectedStrongMatchId = '';
    if (student.id === 'neuroscience-student') {
      expectedStrongMatchId = 'strong-neuro';
    } else if (student.id === 'ml-student') {
      expectedStrongMatchId = 'strong-ml';
    } else if (student.id === 'policy-student') {
      expectedStrongMatchId = 'strong-policy';
    }

    // Compute matches for all candidates
    const candidateMatches = FIXTURE_PROFESSORS.map((prof) => {
      const match = computeMatch(student, prof);
      return {
        prof,
        match,
      };
    });

    // Sort by overallScore descending
    candidateMatches.sort((left, right) => right.match.overallScore - left.match.overallScore);

    const rankings = candidateMatches.map((item, index) => ({
      professorId: item.prof.id,
      professorName: item.prof.fullName,
      overallScore: item.match.overallScore,
      rank: index + 1,
      expectedStrength: item.prof.id === expectedStrongMatchId ? ('strong' as const) : ('weak' as const),
    }));

    const strongMatchIndex = rankings.findIndex((r) => r.professorId === expectedStrongMatchId);
    const strongRank = strongMatchIndex !== -1 ? rankings[strongMatchIndex].rank : 999;
    const mrr = strongRank !== 999 ? 1 / strongRank : 0;

    const distractorMatch = rankings.find((r) => r.professorId === 'weak-distractor');
    const strongMatch = rankings.find((r) => r.professorId === expectedStrongMatchId);

    const strongScore = strongMatch?.overallScore ?? 0;
    const distractorScore = distractorMatch?.overallScore ?? 0;

    // Separation check: strong match overall score must be >= 15 points above the molecular biology distractor score
    const passedSeparationCheck = (strongScore - distractorScore) >= 15;
    const passedRankCheck = strongRank === 1;

    results.push({
      studentId: student.id,
      studentName: student.name,
      expectedStrongMatchId,
      rankings,
      mrr,
      passedSeparationCheck,
      passedRankCheck,
    });
  }

  const passedCount = results.filter((r) => r.passedRankCheck).length;
  const successRate = (passedCount / results.length) * 100;
  const averageMrr = results.reduce((sum, r) => sum + r.mrr, 0) / results.length;
  const allPassed = results.every((r) => r.passedRankCheck && r.passedSeparationCheck);

  return {
    generatedAt: new Date().toISOString(),
    successRate,
    averageMrr,
    allPassed,
    results,
  };
}
