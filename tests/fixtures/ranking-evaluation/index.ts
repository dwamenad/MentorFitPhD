import type { Professor, StudentProfile } from '../../../src/types';

const CURRENT_YEAR = new Date().getFullYear();

type FixtureCase = {
  id: string;
  profile: StudentProfile;
  professors: {
    strong: Professor;
    medium: Professor;
    weak: Professor;
    falsePositiveTrap: Professor;
    stale: Professor;
    duplicate: Professor;
    ambiguousDuplicate: Professor;
    manualOnly: Professor;
  };
};

function preferences(overrides: Partial<StudentProfile['preferences']> = {}): StudentProfile['preferences'] {
  return {
    topicOverlap: 25,
    methodsOverlap: 20,
    trajectory: 15,
    activity: 10,
    network: 10,
    mentorship: 10,
    careerAlignment: 10,
    ...overrides,
  };
}

function profile({
  id,
  field,
  interests,
  methods,
  tags,
  goal = 'Academic',
  pref = preferences(),
}: {
  id: string;
  field: string;
  interests: string;
  methods: string[];
  tags: string[];
  goal?: StudentProfile['careerGoal'];
  pref?: StudentProfile['preferences'];
}): StudentProfile {
  return {
    id,
    name: `${field} Fixture Student`,
    field,
    researchInterests: interests,
    methods,
    interestTags: tags,
    preferredCountries: ['US'],
    careerGoal: goal,
    preferencePreset: 'balanced',
    preferences: pref,
  };
}

function publication({
  id,
  title,
  keywords,
  methods,
  year = CURRENT_YEAR,
}: {
  id: string;
  title: string;
  keywords: string[];
  methods: string[];
  year?: number;
}) {
  return {
    id,
    title,
    year,
    venue: 'Fixture Journal',
    keywords,
    methods,
    coauthors: ['A. Student', 'B. Collaborator', 'C. Researcher'],
  };
}

function numericSuffix(value: string) {
  const total = Array.from(value).reduce((sum, char, index) => sum + char.charCodeAt(0) * (index + 1), 0);
  return `${total % 10000}`.padStart(4, '0');
}

function professor({
  id,
  name,
  department,
  bio,
  keywords,
  methods,
  sourceConfidence = 0.9,
  profileOrigin = 'discovery',
  sourceSummary = 'Discovered from OpenAlex, ORCID public record, Semantic Scholar author graph, faculty or lab page metadata.',
  sourceFetched = true,
  years = [CURRENT_YEAR, CURRENT_YEAR - 1, CURRENT_YEAR - 2],
  highlights = ['Public lab page lists graduate research projects.', 'Recent papers include student coauthors.'],
  orcid = true,
}: {
  id: string;
  name: string;
  department: string;
  bio: string;
  keywords: string[];
  methods: string[];
  sourceConfidence?: number;
  profileOrigin?: Professor['profileOrigin'];
  sourceSummary?: string;
  sourceFetched?: boolean;
  years?: number[];
  highlights?: string[];
  orcid?: boolean;
}): Professor {
  return {
    id,
    fullName: name,
    institution: 'Fixture University',
    department,
    country: 'United States',
    countryCode: 'US',
    profileOrigin,
    sourceType: profileOrigin === 'user' ? 'Faculty Page' : 'Lab Page',
    sourceConfidence,
    sourceSummary,
    sourceFetched,
    highlights,
    urls: {
      orcid: orcid ? `https://orcid.org/0000-0002-${numericSuffix(id)}-999X` : undefined,
      faculty: sourceFetched ? `https://fixture.edu/faculty/${id}` : undefined,
    },
    bio,
    publications: years.map((year, index) => publication({
      id: `${id}-pub-${index}`,
      title: `${keywords[index % keywords.length]} and ${keywords[(index + 1) % keywords.length]} in applied research`,
      keywords,
      methods,
      year,
    })),
  };
}

function buildCase({
  id,
  field,
  interests,
  methods,
  tags,
  strongKeywords,
  mediumKeywords,
  weakKeywords,
}: {
  id: string;
  field: string;
  interests: string;
  methods: string[];
  tags: string[];
  strongKeywords: string[];
  mediumKeywords: string[];
  weakKeywords: string[];
}): FixtureCase {
  const strong = professor({
    id: `openalex-${id}-strong`,
    name: `Dr. ${field.replace(/[^A-Za-z]/g, '')} Strong`,
    department: field,
    bio: `${interests}. Uses ${methods.join(', ')} with active student-facing public lab projects.`,
    keywords: strongKeywords,
    methods,
  });

  return {
    id,
    profile: profile({
      id: `${id}-student`,
      field,
      interests,
      methods,
      tags,
    }),
    professors: {
      strong,
      medium: professor({
        id: `openalex-${id}-medium`,
        name: `Dr. ${field.replace(/[^A-Za-z]/g, '')} Medium`,
        department: field,
        bio: `Related work on ${mediumKeywords.join(', ')} with partial methodological overlap.`,
        keywords: mediumKeywords,
        methods: methods.slice(0, 1),
        sourceConfidence: 0.78,
        sourceSummary: 'Discovered from OpenAlex with ORCID public record.',
      }),
      weak: professor({
        id: `openalex-${id}-weak`,
        name: `Dr. ${field.replace(/[^A-Za-z]/g, '')} Weak`,
        department: 'Molecular Biology',
        bio: `Works on ${weakKeywords.join(', ')} with unrelated biological systems.`,
        keywords: weakKeywords,
        methods: ['Animal Models'],
        sourceConfidence: 0.76,
      }),
      falsePositiveTrap: professor({
        id: `openalex-${id}-trap`,
        name: `Dr. ${field.replace(/[^A-Za-z]/g, '')} Trap`,
        department: 'General Social Science',
        bio: 'Highly visible lab with many public advising pages but weak topic and method overlap.',
        keywords: weakKeywords,
        methods: ['Qualitative Interviews'],
        highlights: [
          'Large public lab website lists many students.',
          'Many public outreach pages mention advising.',
          'Multiple center pages describe training programs.',
          'Public pages have strong lab visibility.',
        ],
        sourceConfidence: 0.82,
      }),
      stale: professor({
        id: `openalex-${id}-stale`,
        name: `Dr. ${field.replace(/[^A-Za-z]/g, '')} Stale`,
        department: field,
        bio: `${interests}. Older profile with the right topics but stale publication activity.`,
        keywords: strongKeywords,
        methods,
        years: [CURRENT_YEAR - 8, CURRENT_YEAR - 9, CURRENT_YEAR - 10],
        sourceConfidence: 0.7,
        sourceFetched: false,
      }),
      duplicate: {
        ...strong,
        id: `manual-${id}-duplicate`,
        urls: {
          ...strong.urls,
          faculty: `https://fixture.edu/duplicate/${id}`,
        },
      },
      ambiguousDuplicate: {
        ...strong,
        id: `manual-${id}-ambiguous`,
        urls: {},
        publications: strong.publications.map((publicationRecord, index) => ({
          ...publicationRecord,
          id: `manual-${id}-ambiguous-pub-${index}`,
          title: `Ambiguous archived profile record ${index + 1} for ${field}`,
        })),
        sourceSummary: 'Manual page metadata only.',
        sourceConfidence: 0.45,
        sourceFetched: false,
        profileOrigin: 'user',
      },
      manualOnly: professor({
        id: `manual-${id}-only`,
        name: `Dr. ${field.replace(/[^A-Za-z]/g, '')} Manual`,
        department: field,
        bio: `${interests}. Manual URL-only page with sparse metadata.`,
        keywords: strongKeywords,
        methods,
        profileOrigin: 'user',
        sourceSummary: 'Manual faculty page metadata only.',
        sourceConfidence: 0.38,
        sourceFetched: false,
        orcid: false,
      }),
    },
  };
}

export const RANKING_EVALUATION_FIXTURES: FixtureCase[] = [
  buildCase({
    id: 'cognitive-neuroscience',
    field: 'Cognitive Neuroscience',
    interests: 'memory consolidation attention neural dynamics EEG fMRI decision making',
    methods: ['EEG', 'fMRI', 'Computational Modeling', 'Neuroimaging'],
    tags: ['memory', 'attention', 'neuroimaging'],
    strongKeywords: ['memory consolidation', 'attention', 'neural dynamics', 'EEG'],
    mediumKeywords: ['attention', 'perception', 'behavior'],
    weakKeywords: ['protein signaling', 'tumor biology', 'cell growth'],
  }),
  buildCase({
    id: 'behavioral-economics',
    field: 'Economics',
    interests: 'behavioral economics risk preferences valuation social decision making',
    methods: ['Field Experiments', 'Survey Methods', 'Computational Modeling'],
    tags: ['decision-making', 'reward', 'risk'],
    strongKeywords: ['risk preferences', 'valuation', 'decision making', 'behavioral economics'],
    mediumKeywords: ['markets', 'survey responses', 'behavior'],
    weakKeywords: ['syntax', 'media framing', 'qualitative discourse'],
  }),
  buildCase({
    id: 'public-health-policy',
    field: 'Public Health / Health Policy',
    interests: 'health policy public health implementation disparities program evaluation',
    methods: ['RCTs', 'Survey Methods', 'Longitudinal Analysis'],
    tags: ['public health', 'policy evaluation', 'inequality'],
    strongKeywords: ['health policy', 'implementation', 'disparities', 'program evaluation'],
    mediumKeywords: ['health systems', 'survey', 'access'],
    weakKeywords: ['visual perception', 'motor control', 'sleep'],
  }),
  buildCase({
    id: 'education-policy',
    field: 'Education Policy',
    interests: 'education policy school accountability inequality program evaluation',
    methods: ['Field Experiments', 'Qualitative Interviews', 'Longitudinal Analysis'],
    tags: ['education', 'policy evaluation', 'inequality'],
    strongKeywords: ['education policy', 'school accountability', 'inequality', 'program evaluation'],
    mediumKeywords: ['schools', 'teachers', 'survey'],
    weakKeywords: ['reinforcement learning', 'neural networks', 'optimization'],
  }),
  buildCase({
    id: 'political-psychology',
    field: 'Political Science',
    interests: 'political psychology identity polarization misinformation affective attitudes',
    methods: ['Survey Methods', 'Field Experiments', 'Computational Modeling'],
    tags: ['social cognition', 'behavior change', 'policy'],
    strongKeywords: ['political psychology', 'polarization', 'misinformation', 'identity'],
    mediumKeywords: ['attitudes', 'voting', 'survey'],
    weakKeywords: ['genomics', 'protein folding', 'cell signaling'],
  }),
  buildCase({
    id: 'computational-social-science',
    field: 'Sociology',
    interests: 'computational social science networks inequality mobility large scale data',
    methods: ['Machine Learning', 'Social Network Analysis', 'Longitudinal Analysis'],
    tags: ['computational modeling', 'inequality', 'social cognition'],
    strongKeywords: ['computational social science', 'networks', 'inequality', 'mobility'],
    mediumKeywords: ['social networks', 'data', 'institutions'],
    weakKeywords: ['clinical trial', 'anxiety treatment', 'diagnosis'],
  }),
  buildCase({
    id: 'sociology-social-work',
    field: 'Sociology / Social Work',
    interests: 'social work policy housing instability family services community intervention inequality',
    methods: ['Qualitative Interviews', 'Survey Methods', 'Longitudinal Analysis'],
    tags: ['inequality', 'policy evaluation', 'social cognition'],
    strongKeywords: ['housing instability', 'family services', 'community intervention', 'inequality'],
    mediumKeywords: ['social policy', 'service delivery', 'survey'],
    weakKeywords: ['computer vision', 'robotics', 'optimization'],
  }),
];

export function allFixtureProfessors(fixture: FixtureCase) {
  return [
    fixture.professors.strong,
    fixture.professors.medium,
    fixture.professors.weak,
    fixture.professors.falsePositiveTrap,
    fixture.professors.stale,
    fixture.professors.manualOnly,
  ];
}
