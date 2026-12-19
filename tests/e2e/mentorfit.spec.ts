import { expect, test, type Page } from '@playwright/test';

const studentProfile = {
  id: 'e2e-student',
  name: 'Alex Chen',
  field: 'Psychology',
  researchInterests: 'memory consolidation attention neural dynamics EEG fMRI decision making',
  methods: ['EEG', 'fMRI', 'Computational Modeling'],
  interestTags: ['memory', 'attention'],
  preferredCountries: ['US'],
  careerGoal: 'Academic',
  preferencePreset: 'balanced',
  preferences: {
    topicOverlap: 25,
    methodsOverlap: 20,
    trajectory: 15,
    activity: 10,
    network: 10,
    mentorship: 10,
    careerAlignment: 10,
  },
};

const discoveredProfessors = [
  professorFixture({
    id: 'openalex-e2e-ada',
    name: 'Dr. Ada Memory',
    keywords: ['memory consolidation', 'attention', 'neural dynamics', 'EEG'],
    methods: ['EEG', 'fMRI', 'Computational Modeling'],
    sourceConfidence: 0.92,
  }),
  professorFixture({
    id: 'openalex-e2e-ben',
    name: 'Dr. Ben Attention',
    keywords: ['attention', 'perception', 'behavioral experiments'],
    methods: ['EEG', 'Survey Methods'],
    sourceConfidence: 0.78,
  }),
];

const manualProfessor = professorFixture({
  id: 'manual-e2e-carmen',
  name: 'Dr. Carmen Faculty',
  keywords: ['memory consolidation', 'attention', 'sleep'],
  methods: ['EEG'],
  sourceConfidence: 0.38,
  profileOrigin: 'user',
  sourceFetched: false,
});

test.beforeEach(async ({ page }) => {
  await mockApi(page);
});

test('core product flow persists through refresh', async ({ page }) => {
  await page.goto('/');

  await page.getByRole('button', { name: /build your profile/i }).click();
  await page.getByPlaceholder('Alex Chen').fill(studentProfile.name);
  await page.getByRole('combobox').click();
  await page.getByRole('option', { name: studentProfile.field }).click();
  await page.getByText('US', { exact: true }).click();
  await page.getByRole('button', { name: /continue/i }).click();

  await page.getByText('Memory').click();
  await page.getByText('Attention').click();
  await page.getByPlaceholder(/I am interested/i).fill(studentProfile.researchInterests);
  await page.getByText('EEG', { exact: true }).click();
  await page.getByText('fMRI', { exact: true }).click();
  await page.getByText('Computational Modeling', { exact: true }).click();
  await page.getByRole('button', { name: /continue/i }).click();

  await page.getByRole('button', { name: /build profile/i }).click();
  await expect(page.getByText('Ranked researchers')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Dr. Ada Memory' }).first()).toBeVisible();
  await expect(page.getByText('Fit', { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/^Evidence \d+$/).first()).toBeVisible();
  await expect(page.getByTestId('provenance-badge-openalex-backed').first()).toBeVisible();

  await page.getByRole('button', { name: /why this score/i }).first().click();
  await expect(page.getByRole('columnheader', { name: 'Contribution' }).first()).toBeVisible();

  await page.getByRole('button', { name: /evaluate professor/i }).click();
  await page.getByPlaceholder(/Paste a Google Scholar/i).fill('https://university.edu/faculty/carmen');
  await page.getByRole('button', { name: /preview evaluation/i }).click();
  await expect(page.getByRole('heading', { name: 'Dr. Carmen Faculty' })).toBeVisible();
  await expect(page.getByText(/Manual URL profiles can still be strong/i)).toBeVisible();
  await page.getByRole('button', { name: /add evaluated professor/i }).click();
  await expect(page.getByRole('heading', { name: 'Dr. Carmen Faculty' }).first()).toBeVisible();

  await page.getByRole('button', { name: /^Shortlist$/ }).first().click();
  await expect(page.getByText('1/5', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: /^Shortlisted$/ }).first().click();
  await expect(page.getByText('0/5', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: /^Shortlist$/ }).first().click();

  const compareButtons = page.getByRole('button', { name: /^Compare$/ });
  await expect(compareButtons).toHaveCount(2);
  await compareButtons.nth(0).click();
  await page.getByRole('button', { name: /compare 2 researchers/i }).click();
  await expect(page.getByText('Comparison Summary')).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Fit score' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Evidence confidence' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Identity confidence' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Source confidence' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Strongest signal' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Weakest signal' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Verify before outreach' })).toBeVisible();

  await page.getByRole('button', { name: /^Results/ }).click();
  await page.getByRole('button', { name: /view dossier/i }).first().click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: /download report/i }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toContain('mentorfit');

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Dr. Ada Memory' }).first()).toBeVisible();
  await expect(page.getByText('1/5', { exact: true }).first()).toBeVisible();
});

async function mockApi(page: Page) {
  await page.route('**/api/auth/me', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        user: null,
        workspace: null,
        authConfig: {
          googleOAuthEnabled: false,
          stripeBillingEnabled: false,
          proPriceLabel: '$19 / month',
        },
      }),
    });
  });

  await page.route('**/api/discover-researchers', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        professors: discoveredProfessors,
        discoveryMeta: {
          generatedAt: new Date().toISOString(),
          candidateCount: 2,
          resultCount: 2,
          sources: [
            { source: 'openAlex', status: 'success', detail: 'Mocked OpenAlex author candidates.' },
            { source: 'orcid', status: 'success', detail: 'Mocked ORCID identity enrichment.' },
            { source: 'semanticScholar', status: 'success', detail: 'Mocked Semantic Scholar graph.' },
            { source: 'facultyPages', status: 'degraded', detail: 'Faculty pages are represented by fixture metadata.' },
          ],
        },
      }),
    });
  });

  await page.route('**/api/ingest-profile', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        professor: manualProfessor,
        match: matchFixture(manualProfessor.id, 69, 38),
        preview: {
          title: 'Dr. Carmen Faculty',
          description: 'Faculty page fixture',
          headings: ['Research', 'Publications', 'Lab'],
          fetched: false,
          fetchNote: 'Metadata preview uses manual URL fixture with lower evidence confidence.',
          sourceType: 'Faculty Page',
          sourceReliability: 0.38,
        },
      }),
    });
  });

  await page.route('**/api/workspace', async (route) => {
    await route.fulfill({
      status: 401,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'Sign in to access this feature.' }),
    });
  });
}

function professorFixture({
  id,
  name,
  keywords,
  methods,
  sourceConfidence,
  profileOrigin = 'discovery',
  sourceFetched = true,
}: {
  id: string;
  name: string;
  keywords: string[];
  methods: string[];
  sourceConfidence: number;
  profileOrigin?: 'discovery' | 'user';
  sourceFetched?: boolean;
}) {
  return {
    id,
    fullName: name,
    institution: 'Fixture University',
    department: 'Cognitive Neuroscience',
    country: 'United States',
    countryCode: 'US',
    profileOrigin,
    sourceType: profileOrigin === 'user' ? 'Faculty Page' : 'Lab Page',
    sourceConfidence,
    sourceSummary: profileOrigin === 'user'
      ? 'Manual faculty page metadata only.'
      : 'Discovered from OpenAlex, ORCID public record, Semantic Scholar author graph, and lab page metadata.',
    sourceFetched,
    highlights: ['Public lab page lists graduate research projects.', 'Recent papers include student coauthors.'],
    urls: {
      orcid: profileOrigin === 'user' ? undefined : `https://orcid.org/0000-0002-${id.slice(-4)}-999X`,
      faculty: `https://fixture.edu/faculty/${id}`,
    },
    bio: `${name} studies ${keywords.join(', ')} using ${methods.join(', ')}.`,
    publications: [0, 1, 2].map((offset) => ({
      id: `${id}-pub-${offset}`,
      title: `${keywords[offset % keywords.length]} and advisor fit evidence`,
      year: new Date().getFullYear() - offset,
      venue: 'Fixture Journal',
      keywords,
      methods,
      coauthors: ['A. Student', 'B. Collaborator'],
    })),
    identityResolution: {
      confidence: profileOrigin === 'user' ? 'low' : 'high',
      matchedSources: profileOrigin === 'user' ? ['manual_url'] : ['openalex', 'orcid', 'semantic_scholar', 'faculty_page'],
      identifiers: profileOrigin === 'user' ? {} : { openAlexId: id, orcidId: `0000-0002-${id.slice(-4)}-999X` },
      evidence: profileOrigin === 'user' ? ['Manual URL profile only.'] : ['OpenAlex author id is the canonical record anchor.'],
      warnings: profileOrigin === 'user' ? ['Manual URL-only profile needs verification.'] : [],
      possibleDuplicateIds: [],
    },
  };
}

function matchFixture(professorId: string, fitScore: number, evidenceConfidenceScore: number) {
  return {
    professorId,
    overallScore: fitScore,
    fitScore,
    evidenceConfidenceScore,
    displayBand: evidenceConfidenceScore < 45 ? 'insufficient_evidence' : 'high_fit_medium_confidence',
    subscores: {
      topic: 80,
      methods: 72,
      trajectory: 68,
      activity: 64,
      network: 58,
      mentorship: 50,
      careerAlignment: 70,
    },
    explanation: `Fit score ${fitScore} with evidence confidence ${evidenceConfidenceScore}.`,
    evidence: ['Topic overlap is visible in recent publication keywords.', 'Methods overlap is visible in public publications.'],
    caveats: ['Verify current advising availability before outreach.'],
    strongestSignals: ['topic', 'methods'],
    weakestSignal: 'network',
    confidence: evidenceConfidenceScore / 100,
    scoreAudit: {
      scoreVersion: 'e2e-fixture',
      weightedInputs: [
        { dimension: 'topic', rawScore: 80, weight: 25, weightedContribution: 20, evidence: ['topic'], caveats: [] },
        { dimension: 'methods', rawScore: 72, weight: 20, weightedContribution: 14, evidence: ['methods'], caveats: [] },
      ],
      missingEvidence: ['Verify current advising availability before outreach.'],
      sourceAgreement: ['Manual fixture source parsed successfully.'],
      sourceConflicts: [],
      finalReason: 'Fixture score audit separates fit from evidence confidence.',
      manualVerificationSuggestions: ['Confirm current publications and advising availability.'],
    },
  };
}

async function openWorkspace(page: Page, count = 2) {
  const pool = [...discoveredProfessors];
  for (let i = 2; i < count; i++) {
    pool.push(professorFixture({ id: 'fixture-' + i, name: 'Fixture ' + i, keywords: ['topic' + i], methods: ['EEG'], sourceConfidence: 0.7 }));
  }
  await page.goto('/');
  await page.evaluate(({ profile, pool }) => {
    localStorage.setItem('mentorfit.student-profile', JSON.stringify(profile));
    localStorage.setItem('mentorfit.professors', JSON.stringify(pool));
  }, { profile: studentProfile, pool });
  await page.reload();
  await expect(page.getByRole('button', { name: /view dossier/i })).toHaveCount(count);
}

for (const width of [375, 1440]) {
  test('one visible dossier and keyboard return at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openWorkspace(page);
    const triggers = page.getByRole('button', { name: /view dossier/i });
    for (const i of [0, 1]) {
      const trigger = triggers.nth(i);
      await trigger.click();
      const dialog = page.getByRole('dialog');
      if (!i && process.env.CAPTURE) {
        await page.waitForTimeout(500);
        await page.screenshot({ path: `docs/screenshots/v2-${process.env.CAPTURE}-${width}.jpg` });
      }
      await expect(dialog).toBeVisible();
      await expect(dialog).toHaveAccessibleName(i ? /Ben Attention/ : /Ada Memory/);
      await expect(page.locator('button').filter({ hasText: /download report/i })).toHaveCount(1);
      await page.keyboard.press('Escape');
      await expect(trigger).toBeFocused();
    }
  });
}

test('four selections survive reload and can be cleared', async ({ page }) => {
  await openWorkspace(page, 5);
  const compare = page.getByRole('button', { name: /^Compare$/ });
  for (let i = 0; i < 4; i++) await compare.first().click();
  await expect(page.getByText('4/4 selected')).toBeVisible();
  await page.reload();
  await expect(page.getByText('4/4 selected')).toBeVisible();
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(compare).toHaveCount(5);
});

test('manual preview recovers from a missing API without a stale confirmation', async ({ page }) => {
  await openWorkspace(page);
  await page.route('**/api/ingest-profile', route => route.fulfill({ status: 404, contentType: 'text/plain', body: 'NOT_FOUND' }), { times: 1 });
  await page.getByRole('button', { name: /evaluate professor/i }).click();
  const url = page.getByPlaceholder(/Paste a Google Scholar/i);
  await url.fill('https://orcid.org/0000-0002-7114-4621');
  await page.getByRole('button', { name: /preview evaluation/i }).click();
  await expect(page.getByRole('alert')).toContainText(/service unavailable/i);
  await page.getByRole('button', { name: /retry preview/i }).click();
  const add = page.getByRole('button', { name: /add evaluated/i });
  await expect(add).toBeVisible();
  await url.fill('file:///private');
  await expect(add).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: /view dossier/i })).toHaveCount(2);
});

test('cancel editing and recover from empty results', async ({ page }) => {
  await openWorkspace(page);
  await page.getByText('Edit profile', { exact: true }).click();
  await page.getByPlaceholder('Alex Chen').fill('Discard me');
  await page.getByRole('button', { name: /cancel editing/i }).click();
  await page.getByLabel('Search researchers').fill('no-match-xyz');
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.getByLabel('Search researchers')).toHaveValue('');
  for (const name of [/^Shortlist/, /^Compare/]) {
    await page.getByRole('navigation').getByRole('button', { name }).click();
    await page.getByRole('button', { name: 'Return to discovery' }).click();
    await expect(page.getByLabel('Search researchers')).toBeVisible();
  }
});

test('a saved profile without a pool finishes automatic discovery', async ({ page }) => {
  await page.addInitScript(profile => localStorage.setItem('mentorfit.student-profile', JSON.stringify(profile)), studentProfile);
  await page.goto('/');
  await expect(page.getByRole('button', { name: /view dossier/i })).toHaveCount(2);
});
