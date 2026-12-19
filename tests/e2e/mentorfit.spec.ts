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

  await page.getByRole('button', { name: /advanced setup/i }).click();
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
  await expect(page.getByText('Research fit:', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Evidence confidence:', { exact: true }).first()).toBeVisible();

  const firstCard = page.locator('article').filter({ has: page.getByRole('heading', { name: 'Dr. Ada Memory' }) });
  await expect(firstCard.getByText('Why it might fit')).toBeVisible();
  await expect(firstCard.getByRole('link', { name: /\(20\d{2}\)/ })).toHaveAttribute('href', /https:\/\/openalex.org\/W/);
  await expect(firstCard.getByText('Not verified. Check the current admissions cycle.')).toBeVisible();
  await page.getByRole('button', { name: /why this score/i }).first().click();
  await expect(page.getByTestId('provenance-badge-openalex-backed').first()).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Contribution' }).first()).toBeVisible();

  await page.getByRole('button', { name: /evaluate professor/i }).click();
  await page.getByPlaceholder(/Paste a Google Scholar/i).fill('https://university.edu/faculty/carmen');
  await page.getByRole('button', { name: /preview evaluation/i }).click();
  await expect(page.getByRole('heading', { name: 'Dr. Carmen Faculty' })).toBeVisible();
  await expect(page.getByText(/Manual URL profiles can still be strong/i)).toBeVisible();
  await page.getByRole('button', { name: /add evaluated professor/i }).click({ force: true });
  await expect(page.getByRole('heading', { name: 'Dr. Carmen Faculty' }).first()).toBeVisible();

  await page.getByRole('button', { name: /^Save$/ }).first().click();
  await expect(page.getByText('1/5', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: /^Saved$/ }).first().click();
  await expect(page.getByText('0/5', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: /^Save$/ }).first().click();

  const compareButtons = page.getByRole('button', { name: /^Compare$/, pressed: false });
  await expect(compareButtons).toHaveCount(2);
  await compareButtons.nth(0).click();
  await page.getByRole('button', { name: /compare 2 researchers/i }).click();
  await expect(page.getByText('Comparison Summary')).toBeVisible();
  await expect(page.getByText('Paper to read', { exact: true })).toHaveCount(2);
  await expect(page.getByText('How to apply')).toHaveCount(2);
  await expect(page.getByText('Not verified', { exact: true })).toHaveCount(2);
  await expect(page.getByText('Question to ask:', { exact: true })).toHaveCount(2);
  await page.getByText('Detailed scores and caveats').click();
  await expect(page.getByRole('cell', { name: 'Fit score' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Evidence confidence' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Identity confidence' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Source confidence' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Strongest signal' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Weakest signal' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Verify before outreach' })).toBeVisible();

  await page.getByRole('button', { name: /^Results/ }).click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: /download report/i }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toContain('mentorfit');

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Dr. Ada Memory' }).first()).toBeVisible();
  await expect(page.getByText('1/5', { exact: true }).first()).toBeVisible();
});

test('discovery failure keeps the profile and retry can show a true no-match result', async ({ page }) => {
  let attempts = 0;
  await page.route('**/api/discover-researchers', async (route) => {
    attempts++;
    if (attempts === 1) {
      await route.fulfill({ status: 404, contentType: 'text/html', body: '<p>Not found</p>' });
    } else {
      await route.fulfill({ json: { professors: [] } });
    }
  });
  await page.goto('/');
  await page.getByRole('button', { name: /advanced setup/i }).click();
  await page.getByPlaceholder('Alex Chen').fill(studentProfile.name);
  await page.getByRole('combobox').click();
  await page.getByRole('option', { name: studentProfile.field }).click();
  await page.getByRole('button', { name: /continue/i }).click();
  await page.getByPlaceholder(/I am interested/i).fill(studentProfile.researchInterests);
  await page.getByText('Memory', { exact: true }).click();
  await page.getByText('EEG', { exact: true }).click();
  await page.getByRole('button', { name: /continue/i }).click();
  await page.getByRole('button', { name: /build profile/i }).click();
  await expect(page.getByRole('heading', { name: /researcher search is unavailable/i })).toBeVisible();
  await expect(page.getByText(/Your profile and saved researchers are still here/i)).toBeVisible();
  await expect(page.getByText(/Unexpected token/i)).toHaveCount(0);
  await page.getByRole('button', { name: /try search again/i }).click();
  await expect(page.getByRole('heading', { name: /no researchers matched this search/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /edit search/i })).toBeVisible();
  expect(attempts).toBe(2);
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
      id: `https://openalex.org/W${id.includes('ada') ? 10 : id.includes('ben') ? 20 : 30}${offset}`,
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

test('advisor briefs and comparison fit a phone layout', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('button', { name: /advanced setup/i }).click();
  await page.getByPlaceholder('Alex Chen').fill(studentProfile.name);
  await page.getByRole('combobox').click();
  await page.getByRole('option', { name: studentProfile.field }).click();
  await page.getByRole('button', { name: /continue/i }).click();
  await page.getByPlaceholder(/I am interested/i).fill(studentProfile.researchInterests);
  await page.getByText('Memory', { exact: true }).click();
  await page.getByText('EEG', { exact: true }).click();
  await page.getByRole('button', { name: /continue/i }).click();
  await page.getByRole('button', { name: /build profile/i }).click();
  const cards = page.locator('article').filter({ hasText: 'Why it might fit' });
  await expect(cards).toHaveCount(2);
  await expect(cards.first().getByRole('button', { name: 'View evidence' })).toBeVisible();
  await cards.first().getByRole('button', { name: 'Compare', exact: true }).click();
  await cards.nth(1).getByRole('button', { name: 'Compare', exact: true }).click();
  await page.getByRole('button', { name: /compare 2 researchers/i }).click();
  const compareHeading = page.getByRole('heading', { name: 'Compare your advisor options' });
  await expect(compareHeading).toBeVisible();
  const briefs = page.locator('article').filter({ hasText: 'Paper to read' });
  await expect(briefs).toHaveCount(2);
  const [first, second] = await Promise.all([briefs.first().boundingBox(), briefs.nth(1).boundingBox()]);
  expect(first).not.toBeNull();
  expect(second).not.toBeNull();
  expect(second!.y).toBeGreaterThan(first!.y);
  expect(first!.x + first!.width).toBeLessThanOrEqual(391);
});

test('quick guest search needs only a topic and passes an optional country', async ({ page }) => {
  const requests: (typeof studentProfile)[] = [];
  await page.route('**/api/discover-researchers', async route => {
    requests.push((route.request().postDataJSON() as { studentProfile: typeof studentProfile }).studentProfile);
    await route.fulfill({ json: { professors: discoveredProfessors } });
  });
  await page.goto('/');
  const form = page.getByRole('form', { name: 'Quick advisor search' });
  await expect(form.getByRole('textbox')).toHaveCount(1);
  await form.getByRole('button', { name: 'Find advisors' }).click();
  await expect(form.getByRole('alert')).toBeVisible();
  await expect(form.getByRole('textbox')).toBeFocused();
  expect(requests).toHaveLength(0);
  await form.getByRole('textbox').fill('attention and social decision-making');
  await form.getByLabel('Country').selectOption('CA');
  await form.getByRole('button', { name: 'Find advisors' }).click();
  await expect(page.getByRole('heading', { name: 'Dr. Ada Memory' }).first()).toBeVisible();
  expect(requests).toHaveLength(1);
  expect(requests[0]).toMatchObject({
    field: 'Any discipline', researchInterests: 'attention and social decision-making',
    preferredCountries: ['CA'], methods: [], preferencePreset: 'balanced',
  });
  await expect(page.getByRole('button', { name: 'Edit profile' }).first()).toBeVisible();
});

test('one-tap example searches without form input, even on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const requests: (typeof studentProfile)[] = [];
  await page.route('**/api/discover-researchers', async route => {
    requests.push((route.request().postDataJSON() as { studentProfile: typeof studentProfile }).studentProfile);
    await route.fulfill({ json: { professors: discoveredProfessors } });
  });
  await page.goto('/');
  const form = page.getByRole('form', { name: 'Quick advisor search' });
  await expect(form.getByRole('textbox')).toHaveValue('');
  await form.getByRole('button', { name: 'Try an example' }).click();
  await expect(page.getByRole('heading', { name: 'Dr. Ada Memory' }).first()).toBeVisible();
  expect(requests).toHaveLength(1);
  expect(requests[0]).toMatchObject({ name: 'Example search', field: 'Psychology', preferencePreset: 'balanced' });
});

test('award lookup is on demand and keeps source outages separate', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let calls = 0;
  await page.route('**/api/advisor-awards', async route => {
    calls++;
    expect(route.request().postDataJSON()).toEqual({ fullName: 'Dr. Ada Memory', institution: 'Fixture University' });
    await route.fulfill({ json: { sources: [
      { source: 'nih', status: 'matched', awards: [{ id: 'R01MH000001', title: 'A public NIH research award',
        url: 'https://reporter.nih.gov/project-details/123', role: 'Contact PI', institution: 'Fixture University',
        startDate: '2024-02-01', endDate: '2028-01-31' }] },
      { source: 'nsf', status: 'unavailable', awards: [] },
    ] } });
  });
  await page.goto('/');
  await page.getByRole('button', { name: /try an example/i }).click();
  const card = page.locator('article').filter({ has: page.getByRole('heading', { name: 'Dr. Ada Memory' }) });
  await card.getByRole('button', { name: /view evidence/i }).click();
  const section = page.getByRole('region', { name: 'Public research awards' });
  await expect(section.getByText(/do not confirm student funding or recruiting/i)).toBeVisible();
  expect(calls).toBe(0);
  await section.getByRole('button', { name: 'Check public awards' }).click();
  await expect(section.getByRole('link', { name: 'A public NIH research award' })).toHaveAttribute('href', 'https://reporter.nih.gov/project-details/123');
  await expect(section.getByText('Source temporarily unavailable.')).toBeVisible();
  await expect(section.getByRole('button', { name: 'Retry award lookup' })).toBeVisible();
  expect(calls).toBe(1);
});

test('phone-sized admissions pilot keeps recruiting and application status separate', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const published = { ...discoveredProfessors[0], fullName: 'David Victor Smith', institution: 'Temple University',
    identityResolution: { ...discoveredProfessors[0].identityResolution, identifiers: { openAlexId: 'A5070030457' } } };
  await page.route('**/api/discover-researchers', route => route.fulfill({ json: { professors: [published, discoveredProfessors[1]] } }));
  await page.goto('/');
  await page.getByRole('button', { name: /try an example/i }).click();
  const card = page.locator('article').filter({ has: page.getByRole('heading', { name: 'David Victor Smith' }) });
  await card.getByRole('button', { name: /view evidence/i }).click();
  const section = page.getByRole('region', { name: 'Can I still apply?' });
  await expect(section.getByText('Listed as recruiting', { exact: true }).first()).toBeVisible();
  await expect(section.getByText(/standard deadline passed/i).first()).toBeVisible();
  await expect(section.getByRole('link', { name: 'Program admissions' }).first()).toHaveAttribute('href', /temple\.edu/);
  await section.getByText('See four sourced admissions examples').click();
  await expect(section.getByText('Not recruiting for this cycle')).toBeVisible();
  await expect(section.getByText('Applications closed')).toBeVisible();
  await expect(section.getByText(/Fall 2027/)).toHaveCount(5);
  await expect(page.getByRole('button', { name: 'Check public awards' })).toBeVisible();
});

for (const width of [1440, 760, 320]) {
  test(`advisor footer fits its own panel at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 960 });
    await page.goto('/');
    await page.getByRole('button', { name: /try an example/i }).click();
    if (width < 1280) await page.getByRole('button', { name: /view evidence/i }).first().click();
    const actions = page.getByRole('group', { name: 'Advisor actions' });
    await expect(actions.getByRole('button', { name: 'Download report' })).toBeVisible();
    await actions.getByRole('button', { name: 'Add to shortlist' }).click();
    await actions.getByRole('button', { name: 'Add to compare' }).click();

    for (const label of ['Remove from shortlist', 'Remove from compare', 'Download report']) {
      const button = actions.getByRole('button', { name: label });
      await expect(button).toBeVisible();
      const contained = await button.evaluate(node => {
        const outer = node.getBoundingClientRect();
        return outer.height >= 44 && [...node.querySelectorAll('svg, span')].every(child => {
          const rect = child.getBoundingClientRect();
          return rect.left >= outer.left && rect.right <= outer.right && rect.top >= outer.top && rect.bottom <= outer.bottom
            && (!(child instanceof HTMLElement) || child.scrollWidth <= child.clientWidth + 1);
        });
      });
      expect(contained, `icon and label fit inside ${label}`).toBe(true);
    }
    const download = await actions.getByRole('button', { name: 'Download report' }).boundingBox();
    const shortlist = await actions.getByRole('button', { name: 'Remove from shortlist' }).boundingBox();
    const compare = await actions.getByRole('button', { name: 'Remove from compare' }).boundingBox();
    expect(download!.y).toBeGreaterThanOrEqual(Math.max(shortlist!.y + shortlist!.height, compare!.y + compare!.height));
    if (width === 320) expect(compare!.y).toBeGreaterThanOrEqual(shortlist!.y + shortlist!.height);
  });
}

test('advanced setup continues without a focus tag or method choice', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /advanced setup/i }).click();
  await page.getByPlaceholder('Alex Chen').fill(studentProfile.name);
  await page.getByRole('combobox').click();
  await page.getByRole('option', { name: studentProfile.field }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  const next = page.getByRole('button', { name: 'Continue' });
  await expect(page.getByText(/no tags or methods are required/i)).toBeVisible();
  await expect(next).toBeDisabled();
  await page.getByRole('textbox', { name: 'Research interests' }).fill(studentProfile.researchInterests);
  await expect(next).toBeEnabled();
  await next.click();
  await expect(page.getByRole('button', { name: 'Build Profile' })).toBeVisible();
  await page.getByRole('button', { name: 'Back' }).click();
  const noPreference = page.getByRole('button', { name: 'No method preference' });
  await expect(noPreference).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Survey Methods' }).click();
  await expect(noPreference).toHaveAttribute('aria-pressed', 'false');
  await noPreference.click();
  await expect(page.getByRole('button', { name: 'Survey Methods' })).toHaveAttribute('aria-pressed', 'false');
  await next.click();
  const request = page.waitForRequest(r => r.url().endsWith('/api/discover-researchers'));
  await page.getByRole('button', { name: 'Build Profile' }).click();
  expect((await request).postDataJSON().studentProfile.methods).toEqual([]);
  await expect(page.getByText('Ranked researchers')).toBeVisible();
});
