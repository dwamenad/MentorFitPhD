import AxeBuilder from '@axe-core/playwright';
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
    keywords: ['attention', 'perception', 'behavioral experiments','memory consolidation','neural dynamics'],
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

  await page.getByRole('button', { name: /add research preferences/i }).click();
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
  await expect(page.getByRole('article')).toHaveCount(2);
  await expect(page.getByRole('heading', { name: 'Dr. Ada Memory' }).first()).toBeVisible();
  await expect(page.getByText(/^(Repeated|Related) publication evidence$/).first()).toBeVisible();
  await expect(page.getByText('Supervision unverified').first()).toBeVisible();

  const firstCard = page.locator('article').filter({ has: page.getByRole('heading', { name: 'Dr. Ada Memory' }) });
  await expect(firstCard.getByText(/relevant papers/)).toBeVisible();
  await expect(firstCard.getByRole('link')).toHaveAttribute('href', /https:\/\/openalex.org\/W/);
  await expect(firstCard.getByText(/Recruiting · Unknown/)).toBeVisible();
  await firstCard.getByRole('button',{name:'View profile'}).click();
  await page.getByText('How matching works').click();
  await expect(page.getByText(/We look for direct terms/)).toBeVisible();

  await page.getByRole('button',{name:/Back to results/}).click();
  const input=page.getByLabel('Search researchers');
  await input.fill('https://university.edu/faculty/carmen');
  await input.press('Enter');
  await expect(page.getByRole('main',{name:/Carmen Faculty/})).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('article')).toHaveCount(3);

  await page.getByRole('button', { name: /^Save$/ }).first().click();
  await expect(page.getByRole('button',{name:/^Shortlist 1$/})).toBeVisible();
  await page.getByRole('button', { name: /^Saved$/ }).first().click();
  await expect(page.getByRole('button',{name:/^Shortlist 0$/})).toBeVisible();
  await page.getByRole('button', { name: /^Save$/ }).first().click();

  const compareButtons = page.getByRole('button', { name: /^Compare$/, pressed: false });
  await expect(compareButtons).toHaveCount(3);
  await compareButtons.first().click();
  await compareButtons.first().click();
  await page.getByRole('button', { name: /compare 2 researchers/i }).click();
  await expect(page.getByRole('article')).toHaveCount(0);
  await expect(page.getByRole('table').getByRole('link',{name:'View profile'})).toHaveCount(2);
  await expect(page.getByRole('row',{name:/Recruiting Unknown Unknown/})).toBeVisible();
  await expect(page.getByRole('region',{name:'Application comparison'})).toBeVisible();
  await expect(page.getByText('Detailed scores and caveats')).toHaveCount(0);
  await page.getByRole('button', { name: /^Discover/ }).click();
  await page.getByRole('button',{name:'Help & sources'}).click();
  await page.getByText('See four sourced admissions examples').click();
  await expect(page.getByText(/Standard deadline passed/).first()).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /view profile/i }).first().click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: /download report/i }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toContain('mentorfit');

  await page.reload();
  await page.getByRole('button', {name:'Return to workspace', exact:true}).click();
  await expect(page.getByRole('main',{name:/Ada Memory researcher profile/})).toBeVisible();
  await page.getByRole('button',{name:/Back to results/}).click();
  await expect(page.getByRole('heading', { name: 'Dr. Ada Memory' }).first()).toBeVisible();
  await expect(page.getByRole('button',{name:/^Shortlist 1$/})).toBeVisible();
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
  await page.getByRole('button', { name: /add research preferences/i }).click();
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
    department: id.includes('ben') ? 'Psychology' : 'Cognitive Neuroscience',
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
      title: `${keywords[offset % keywords.length]} and advisor fit evidence on working memory, selective attention and social decision-making`,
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
  // Seed once before the first render so session hydration cannot race fixture setup.
  await page.addInitScript(({ profile, pool }) => {
    if (sessionStorage.getItem('workspace-fixture-ready')) return;
    sessionStorage.setItem('workspace-fixture-ready', 'true');
    localStorage.setItem('mentorfit.student-profile', JSON.stringify(profile));
    localStorage.setItem('mentorfit.professors', JSON.stringify(pool));
  }, { profile: studentProfile, pool });
  await page.goto('/');
  await page.getByRole('button', {name:'Return to workspace', exact:true}).click();
  await expect(page.getByRole('button', { name: /view profile/i })).toHaveCount(count);
}

for (const width of [375, 1440]) {
  test('one visible dossier and keyboard return at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openWorkspace(page);
    const triggers = page.getByRole('button', { name: /view profile/i });
    for (const i of [0, 1]) {
      const trigger = triggers.nth(i);
      await trigger.click();
      const dialog = page.getByRole(width>=1024?'complementary':'main');
      if (!i && process.env.CAPTURE) {
        await page.waitForTimeout(500);
        await page.screenshot({ path: `docs/screenshots/v2-${process.env.CAPTURE}-${width}.jpg` });
      }
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole('heading', { name: 'Why this advisor matches',exact:true })).toBeInViewport();
      expect(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
      await page.keyboard.press('Tab');
      await expect(dialog.locator(':focus')).toHaveCount(1);
      await expect(dialog).toHaveAccessibleName(i ? /Ben Attention/ : /Ada Memory/);
      await expect(page.locator('button').filter({ hasText: /download report/i })).toHaveCount(1);
      await page.keyboard.press('Escape');
      await expect(trigger).toBeFocused();
    }
  });
}

test('four selections survive reload and can be cleared', async ({ page }) => {
  await openWorkspace(page, 5);
  const compare = page.getByRole('button', { name: /^Compare$/, pressed: false });
  for (let i = 0; i < 4; i++) await compare.first().click();
  await expect(page.getByText('4/4 selected')).toBeVisible();
  await page.reload();
  await page.getByRole('button', {name:'Return to workspace', exact:true}).click();
  await expect(page.getByText('4/4 selected')).toBeVisible();
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(compare).toHaveCount(5);
});

test('manual preview recovers from a missing API without a stale confirmation', async ({ page }) => {
  await openWorkspace(page);
  await page.route('**/api/ingest-profile', route => route.fulfill({ status: 404, contentType: 'text/plain', body: 'NOT_FOUND' }), { times: 1 });
  const url=page.getByLabel('Search researchers');
  await url.fill('https://orcid.org/0000-0002-7114-4621');
  await url.press('Enter');
  await expect(page.getByRole('alert')).toBeVisible();
  await url.press('Enter');
  await expect(page.getByRole('main',{name:/researcher profile/})).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('article')).toHaveCount(3);
});

test('cancel editing and recover from empty results', async ({ page }) => {
  await openWorkspace(page);
  await page.getByText('Research brief', { exact: true }).click();
  await page.getByPlaceholder('Alex Chen').fill('Discard me');
  await page.getByRole('button', { name: /cancel editing/i }).click();
  await page.route('**/api/discover-researchers',r=>r.fulfill({json:{professors:[]}}),{times:1});
  const search=page.getByLabel('Search researchers');
  await search.fill('no-match-xyz');
  await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>resolve())));
  await expect(search).toBeFocused();
  await search.press('Enter');
  await expect(page.getByText('No researchers matched this search')).toBeVisible();
  await expect(search).toHaveValue('no-match-xyz');
  await search.fill(studentProfile.researchInterests);
  await search.press('Enter');
  await expect(page.getByRole('article')).toHaveCount(2);
  for (const name of [/^Shortlist/, /^Compare/]) {
    await page.getByRole('navigation').getByRole('button', { name }).click();
    await page.getByRole('button', { name: 'Return to discovery' }).click();
    await expect(page.getByLabel('Search researchers')).toBeVisible();
  }
});

test('a saved profile without a pool finishes automatic discovery', async ({ page }) => {
  await page.addInitScript(profile => localStorage.setItem('mentorfit.student-profile', JSON.stringify(profile)), studentProfile);
  await page.goto('/');
  await page.getByRole('button', {name:'Return to workspace', exact:true}).click();
  await expect(page.getByRole('button', { name: /view profile/i })).toHaveCount(2);
});

test('advisor briefs and comparison fit a phone layout', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('button', { name: /add research preferences/i }).click();
  await page.getByPlaceholder('Alex Chen').fill(studentProfile.name);
  await page.getByRole('combobox').click();
  await page.getByRole('option', { name: studentProfile.field }).click();
  await page.getByRole('button', { name: /continue/i }).click();
  await page.getByPlaceholder(/I am interested/i).fill(studentProfile.researchInterests);
  await page.getByText('Memory', { exact: true }).click();
  await page.getByText('EEG', { exact: true }).click();
  await page.getByRole('button', { name: /continue/i }).click();
  await page.getByRole('button', { name: /build profile/i }).click();
  const cards = page.locator('article');
  await expect(cards).toHaveCount(2);
  await expect(cards.first().getByRole('button', { name: 'View profile' })).toBeVisible();
  await cards.first().getByRole('button', { name: 'Compare', exact: true }).click();
  await cards.nth(1).getByRole('button', { name: 'Compare', exact: true }).click();
  await page.getByRole('button', { name: /compare 2 researchers/i }).click();
  const compareHeading = page.getByRole('heading', { name: 'Compare advisors' });
  await expect(compareHeading).toBeVisible();
  await expect(page.getByRole('table').getByRole('link',{name:'View profile'})).toHaveCount(2);
  await expect(page.getByRole('article')).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('quick guest search needs only a topic and passes an optional country', async ({ page }) => {
  const requests: (typeof studentProfile)[] = [];
  await page.route('**/api/discover-researchers', async route => {
    requests.push((route.request().postDataJSON() as { studentProfile: typeof studentProfile }).studentProfile);
    await route.fulfill({ json: { professors: [
      { ...discoveredProfessors[0], countryCode: 'CA', country: 'Canada' },
      discoveredProfessors[1],
    ] } });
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
  await expect(page.getByRole('heading', { name: 'Dr. Ben Attention' })).toHaveCount(0);
  expect(requests).toHaveLength(1);
  expect(requests[0]).toMatchObject({
    field: 'Any discipline', researchInterests: 'attention and social decision-making',
    preferredCountries: ['CA'], methods: [], preferencePreset: 'balanced',
  });
  await expect(page.getByRole('button', { name: 'Research brief' }).first()).toBeVisible();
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
  expect(requests[0]).toMatchObject({ name: 'Example search', field: 'Psychology', preferencePreset: 'balanced',
    researchInterests: 'working memory and selective attention', methods: ['EEG', 'fMRI'] });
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
  await card.getByRole('button', { name: /view profile/i }).click();
  await page.getByRole('button',{name:'Opportunities',exact:true}).click();
  const section = page.getByRole('region', { name: 'Public research awards' });
  await expect(section.getByText(/do not confirm student funding or recruiting/i)).toBeVisible();
  expect(calls).toBe(0);
  await section.getByRole('button', { name: 'Check public awards' }).click();
  await expect(section.getByRole('link', { name: 'A public NIH research award' })).toHaveAttribute('href', 'https://reporter.nih.gov/project-details/123');
  await expect(section.getByText('Source temporarily unavailable.')).toBeVisible();
  await expect(section.getByRole('button', { name: 'Retry award lookup' })).toBeVisible();
  expect(calls).toBe(1);
});

test('preview validates input, blocks duplicates and handles proxy and source failures', async ({ page }) => {
  await openWorkspace(page);
  const input = page.getByLabel('Search researchers');
  const submit = page.getByRole('button',{name:'Search',exact:true});
  const alert = page.getByRole('alert');
  await input.fill('file:///private');
  await submit.click();
  await expect(alert).toContainText('HTTP or HTTPS');
  await input.fill(discoveredProfessors[0].urls.faculty + '#bio');
  await submit.click();
  await expect(page.getByRole('main',{name:/Ada Memory/})).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('article')).toHaveCount(2);
  await input.fill('https://example.edu/people/faculty');
  for (const [status, contentType, body, message] of [
    [200, 'text/html', '<html>SPA</html>', 'Service unavailable'],
    [200, 'application/json', '{invalid', 'Service unavailable'],
    [429, 'application/json', '{"error":"Rate limit reached."}', 'Rate limit'],
    [504, 'text/plain', 'Gateway', 'timed out'],
  ] as const) {
    await page.route('**/api/ingest-profile', route => route.fulfill({ status, contentType, body }), { times: 1 });
    await submit.click();
    await expect(alert).toContainText(message);
    await expect(page.getByRole('button', { name: /add evaluated/i })).toHaveCount(0);
  }
});

for (const width of [375, 768, 1440]) {
  test(`responsive discovery at ${width}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 980 });
    const check = async (step: string) => {
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(350);
      expect(await page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(info.project.name === 'dark');
      expect(await page.evaluate(() => Math.max(...[document.documentElement, ...document.querySelectorAll('main, nav, [role=dialog]')].map(el => el.scrollWidth - el.clientWidth)))).toBeLessThanOrEqual(1);
      if (process.env.CAPTURE_PHASE2) await page.screenshot({ path: `docs/screenshots/phase2/${step}-${info.project.name}-${width}.jpg`, quality: 88 });
    };
    await page.goto('/');
    await check('search');
    await page.getByRole('button', { name: /try an example/i }).click();
    const cards = page.getByRole('article');
    await expect(cards).toHaveCount(2);
    await check('discover');
    await expect(cards.first().getByRole('heading').first()).toBeInViewport();
    await page.getByRole('button', { name: 'More filters', exact: true }).click();
    const drawer = page.getByRole('dialog');
    await expect(drawer).toBeVisible();
    await drawer.getByLabel('Department or field').fill('Cognitive Neuroscience');
    const filteredRequest=page.waitForRequest('**/api/discover-researchers');
    await drawer.getByRole('button', { name: 'Show results' }).click();
    expect((await filteredRequest).postDataJSON().studentProfile.indexFilters.department).toBe('Cognitive Neuroscience');
    await expect(cards).toHaveCount(1);
    await page.getByRole('button', { name: 'Clear filters' }).click();
    await expect(cards).toHaveCount(2);
    await cards.first().getByRole('button', { name: 'View profile' }).click();
    await expect(page.getByRole('main')).toBeVisible();
    await check('evidence');
    await page.keyboard.press('Escape');
    for (let i = 0; i < 2; i++) await cards.nth(i).getByRole('button', { name: 'Compare', exact: true }).click();
    await page.getByRole('button', { name: /compare 2 researchers/i }).click();
    await expect(page.getByRole('table')).toBeVisible();
    await check('compare');
  });
}

test('optional name and methods, draft recovery, custom tag and topic priority', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');
  await page.getByRole('button', { name: /add research preferences/i }).click();
  await page.getByLabel('Entry term').fill('Fall');
  await page.getByLabel('Entry year').fill('2028');
  await page.getByRole('combobox').click();
  await page.getByRole('option', { name: studentProfile.field }).click();
  await page.getByRole('button', { name: /continue/i }).click();
  await page.getByLabel('Research interests').fill('Social trust and learning');
  await expect(page.getByRole('button',{name:'No method preference'})).toHaveAttribute('aria-pressed','true');
  await page.getByLabel('Custom topic').fill('Social learning');
  await page.getByRole('button', { name: 'Add tag' }).click();
  await page.reload();
  await page.getByRole('button', { name: /add research preferences/i }).click();
  await expect(page.getByLabel('Research interests')).toHaveValue('Social trust and learning');
  await page.getByRole('button', { name: /continue/i }).click();
  await expect(page.getByText('Advanced weights')).toHaveCount(0);
  const request = page.waitForRequest('**/api/discover-researchers');
  await page.getByRole('button', { name: /build profile/i }).click();
  expect((await request).postDataJSON().studentProfile).toMatchObject({
    entryTerm: 'Fall', entryYear: 2028, methods: [], interestTags: ['Social learning'], preferencePreset: 'balanced',
  });
});

test('saved profiles survive discovery refresh with a different pool', async ({ page }) => {
  await openWorkspace(page);
  await page.getByRole('button', { name: 'Save', exact: true }).first().click();
  await page.route('**/api/discover-researchers', route => route.fulfill({ json: { professors: [discoveredProfessors[1]] } }));
  await page.getByRole('button',{name:'Search',exact:true}).click();
  await expect(page.getByText('Previous search')).toBeVisible();
  await page.reload();
  await page.getByRole('button', {name:'Return to workspace', exact:true}).click();
  await page.getByRole('navigation').getByRole('button', { name: /^Shortlist/ }).click();
  await expect(page.getByRole('heading', { name: 'Dr. Ada Memory' })).toBeVisible();
});

test('guest expands a limited sample and inspects the new source record on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const requests: boolean[] = [];
  await page.route('**/api/discover-researchers', route => {
    const expanded = route.request().postDataJSON().expanded;
    requests.push(expanded);
    return route.fulfill({ json: {
      professors: [{ ...discoveredProfessors[expanded ? 1 : 0], claims: [{
        label: 'Affiliation', value: 'Fixture University', source: 'https://openalex.org/A123',
        extraction: 'OpenAlex last known', retrievedAt: '2025-01-01', confidence: 'medium', conflict: true,
      }] }],
      discoveryMeta: { queryCount: expanded ? 5 : 3, expanded, poolSize: 50, candidateCount: 12,
        generatedAt: new Date().toISOString(), resultCount: 1, sources: [] },
    } });
  });
  await page.goto('/');
  await page.getByRole('button', { name: /try an example/i }).click();
  await page.getByRole('button', { name: /expand discovery/i }).click();
  await expect(page.getByText('Dr. Ben Attention').first()).toBeVisible();
  await expect(page.getByText('Dr. Ada Memory').first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await page.getByRole('button', { name: 'View profile' }).first().click();
  await page.getByText('Identity and source records').click();
  await expect(page.getByText(/Conflicting records/)).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Search',exact:true}).click();
  await expect.poll(()=>requests).toEqual([false,true,false]);
  await expect(page.getByText('Dr. Ben Attention')).toHaveCount(0);
  await page.getByRole('button',{name:/expand discovery/i}).click();
  await expect(page.getByText('Dr. Ben Attention').first()).toBeVisible();
  expect(requests).toEqual([false,true,false,true]);
});

test('profile deep link restores the researcher and preserves the filtered results on return', async ({ page }) => {
  await openWorkspace(page);
  await page.getByLabel('Search researchers').fill('Ada');
  await page.getByRole('button', { name: 'View profile' }).first().click();
  const dialog = page.getByRole('main');
  await expect(page).toHaveURL(/#researcher\/openalex-e2e-ada$/);
  await dialog.getByRole('button', { name: 'Publications', exact: true }).click();
  await dialog.getByRole('button', { name: 'Recent', exact: true }).click();
  await expect(dialog.getByRole('button', { name: 'Recent', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog.getByText(/Shared terms/).first()).toBeVisible();
  await dialog.getByRole('button', { name: 'Back to results' }).click();
  await expect(page.getByLabel('Search researchers')).toHaveValue('Ada');
  await page.getByRole('button', { name: 'View profile' }).first().click();
  await page.reload();
  await page.getByRole('button', {name:'Return to workspace', exact:true}).click();
  await expect(dialog).toHaveAccessibleName(/Ada Memory/);
  await expect(dialog.locator('dl').filter({hasText:'Faculty listing'}).getByText('Unknown',{exact:true})).toBeVisible();
});

for (const width of [375, 1440]) {
  test('application journey with reading, comparison and exports at ' + width, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await openWorkspace(page);
    const saved = page.getByRole('navigation', { name: 'Workspace' }).getByRole('button', { name: /^Shortlist/ });
    await page.getByRole('button', { name: 'View profile' }).first().click();
    const dialog = page.getByRole('main');
    await dialog.getByRole('button', { name: 'Add to shortlist' }).click();
    await dialog.getByRole('button', { name: 'Save paper', exact: true }).first().click();
    await dialog.getByRole('button', { name: 'Add to compare' }).click();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Compare', exact: true, pressed: false }).first().click();
    await page.getByRole('button', { name: /compare 2 researchers/i }).click();
    await expect(page.getByRole('region', { name: 'Application comparison' })).toBeVisible();
    await saved.click();
    await page.getByText(/Manage application · Exploring/).first().click();
    await page.getByLabel('Application stage').selectOption('Contacted');
    await page.getByLabel('Tags', { exact: true }).fill('priority');
    await page.getByLabel('My deadline').fill('2028-10-12');
    await page.getByLabel('Private notes').fill('Attend lab meeting');
    await page.getByLabel('Contact history').fill('Sent project question');
    await page.getByLabel('Follow up on').fill('2027-01-08');
    await page.getByLabel('Funding terms',{exact:true}).check();
    await page.getByLabel('Next action').fill('Prepare CV');
    await page.getByLabel('Program link').fill('https://example.edu/program');
    await page.getByLabel('CV', { exact: true }).check();
    await page.getByLabel('Why I saved this paper').fill('Read before meeting');
    await page.getByLabel('Read', { exact: true }).check();
    let removalPrompt = '';
    page.once('dialog', async dialog => {
      removalPrompt = dialog.message();
      await dialog.dismiss();
    });
    await page.getByRole('button', {name: 'Remove paper'}).first().click();
    expect(removalPrompt).toContain('notes and read status');
    await expect(page.getByLabel('Why I saved this paper')).toHaveValue('Read before meeting');
    await expect(page.getByLabel('Read', {exact: true})).toBeChecked();
    await page.getByRole('button', { name: 'Draft outreach' }).click();
    await expect(page.getByLabel('Outreach draft')).toHaveValue(/advisor fit evidence/);
    await page.getByLabel('Application stage').scrollIntoViewIfNeeded();
    expect(await page.locator('main').evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
    if (process.env.CAPTURE_PHASE5) await page.screenshot({ path: 'docs/screenshots/phase5/saved-' + info.project.name + '-' + width + '.jpg' });
    await page.getByText(/Application filters and exports/).click();
    for (const name of ['Export CSV', 'Export report', 'Download full workspace JSON']) {
      const pending = page.waitForEvent('download');
      await page.getByRole('button', { name, exact: true }).click();
      const file = await (await pending).path();
      const data = await (await import('node:fs/promises')).readFile(file, 'utf8');
      expect(data).toContain('Attend lab meeting');
      expect(data).toContain('Sent project question');
      expect(data).toContain('Funding terms');
      expect(data).toContain('Read before meeting');
      expect(data).toContain('https://openalex.org/W10');
    }
    await page.reload();
    await page.getByRole('button', {name:'Return to workspace', exact:true}).click();
    await saved.click();
    await page.getByText(/Application filters and exports/).click();
    await page.getByLabel('Filter by stage').selectOption('Contacted');
    await page.getByLabel('Search researchers').fill('priority');
    await page.getByText(/Manage application · Contacted/).first().click();
    await expect(page.getByLabel('Private notes')).toHaveValue('Attend lab meeting');
    await expect(page.getByLabel('Read', { exact: true })).toBeChecked();
    await page.getByRole('button', { name: /Saved papers \(/ }).click();
    await expect(page.getByLabel('Why I saved this paper')).toHaveValue('Read before meeting');
    await page.getByRole('button', { name: 'Clear filters' }).click();
    await page.getByText(/Manage application · Contacted/).first().click();
    page.once('dialog', d => d.accept());
    await page.getByRole('button', { name: 'Delete application data' }).click();
    await page.reload();
    await page.getByRole('button', {name:'Return to workspace', exact:true}).click();
    await saved.click();
    await expect(page.getByText(/Manage application · Exploring/)).toBeVisible();
    await expect(page.getByLabel('Private notes')).toHaveValue('');
  });
}

test('guest longlist survives reload with four independent comparison slots', async ({ page }) => {
  await openWorkspace(page, 6);
  for (let i = 0; i < 6; i++) await page.getByRole('button', { name: 'Save', exact: true }).first().click();
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Compare', exact: true, pressed: false }).first().click();
  await page.reload();
  await page.getByRole('button', {name:'Return to workspace', exact:true}).click();
  await expect(page.getByRole('button',{name:/^Shortlist 6$/})).toBeVisible();
  await expect(page.getByText('4/4 selected')).toBeVisible();
  await page.getByRole('navigation', { name: 'Workspace' }).getByRole('button', { name: /^Shortlist/ }).click();
  await expect(page.getByText('Manage application · Exploring', { exact: true })).toHaveCount(6);
});

test('a stale tab cannot erase the newer selection', async ({ page, context }) => {
  await openWorkspace(page);
  const other = await context.newPage();
  await other.goto('/');
  await expect(other.getByRole('article')).toHaveCount(2);
  await page.getByRole('button', { name: 'Save', exact: true }).first().click();
  await expect(other.getByText(/Another tab changed/).first()).toBeVisible();
  await other.getByRole('button', { name: 'Save', exact: true }).last().click();
  await page.reload();
  await page.getByRole('button', {name:'Return to workspace', exact:true}).click();
  await expect(page.getByRole('article').filter({ hasText: 'Ada Memory' }).getByRole('button', { name: 'Saved', exact: true })).toBeVisible();
});

test('AA scan and keyboard navigation', async ({page}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const scan = async () => {
    const { violations } = await new AxeBuilder({page})
      .withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
    for (const v of violations) console.log('ISSUE', v.id, v.nodes[0].target, v.nodes[0].failureSummary);
    expect.soft(violations.map(v => v.id)).toEqual([]);
  };
  await page.goto('/');
  const service = page.getByRole('button', {name:'Service status'});
  await service.waitFor();
  await scan();
  await service.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Shift+Tab');
  await expect(dialog.locator(':focus')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect.soft(service).toBeFocused({timeout:1500});
  await openWorkspace(page);
  await page.keyboard.press('Tab');
  await expect(page.getByText('Skip to workspace')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();
  await scan();
  await page.getByRole('button',{name:'View profile'}).first().click();
  await expect(page.getByRole('main')).toBeVisible();
  await page.getByRole('main').getByText('How matching works').click();
  await expect(page.getByRole('main').getByText(/Topics come first/).first()).toBeVisible();
  await scan();
});

for (const width of [375,768,1440]) {
  test('large text and saved pool at ' + width, async ({page}, info) => {
    await page.setViewportSize({width,height:900});
    await openWorkspace(page,50);
    await page.evaluate(() => {
      const pool = JSON.parse(localStorage.getItem('mentorfit.professors')!);
      pool.forEach((p:any,i:number) => {
        p.fullName = 'Dr. Alexandra ' + 'Montgomery'.repeat(5) + i;
        p.institution = 'International University of ' + 'Neuropsychology'.repeat(4);
      });
      localStorage.setItem('mentorfit.professors',JSON.stringify(pool));
      localStorage.setItem('mentorfit.shortlist-ids',JSON.stringify(pool.slice(0,40).map((p:any)=>p.id)));
    });
    await page.reload();
    await page.getByRole('button', {name:'Return to workspace', exact:true}).click();
    await page.addStyleTag({content:'html {font-size: 125% !important}'});
    await page.getByRole('navigation').getByRole('button',{name:/^Shortlist/}).click();
    const buttons = page.getByRole('button',{name:'View profile'});
    await expect(buttons).toHaveCount(40);
    await buttons.first().scrollIntoViewIfNeeded();
    if (process.env.CAPTURE_PHASE6) await page.screenshot({path:'docs/screenshots/phase6/'+info.project.name+width+'.jpg'});
    expect(await page.locator('html, main, nav').evaluateAll(nodes=>nodes.map(n=>n.scrollWidth-n.clientWidth))).toEqual([0,0,0]);
  });
}

test('offline and rate limited searches preserve results and allow retry', async ({page}) => {
  await openWorkspace(page);
  const retry = page.getByRole('button',{name:'Try search again'});
  await page.context().setOffline(true);
  await page.route('**/api/discover-researchers',route=>route.abort('internetdisconnected'),{times:1});
  await page.getByRole('button',{name:'Search',exact:true}).click();
  await expect(page.getByText(/Offline. Reconnect/)).toBeVisible();
  await page.context().setOffline(false);
  await page.route('**/api/discover-researchers',route=>route.fulfill({status:429,json:{}}),{times:1});
  await retry.click();
  await expect(page.getByText(/Rate limit reached/)).toBeVisible();
  await expect(page.getByRole('button',{name:'View profile'})).toHaveCount(2);
  await retry.click();
  await expect(retry).toHaveCount(0);
});

test('reset cancels discovery and removes drafts', async ({page}) => {
  await openWorkspace(page);
  await page.evaluate(()=>sessionStorage.setItem('mentorfit.profile-draft.new','draft'));
  let release!: () => void;
  const hold = new Promise<void>(resolve=>{release=resolve});
  await page.route('**/api/discover-researchers',async route=>{
    await hold;
    await route.fulfill({json:{professors:discoveredProfessors}});
  });
  const failed = page.waitForEvent('requestfailed',r=>r.url().endsWith('/api/discover-researchers'));
  await page.getByRole('button',{name:'Search',exact:true}).click();
  await expect(page.getByText(/Searching public records/)).toBeVisible();
  await page.getByRole('button',{name:'Workspace menu'}).click();
  for (let i=0;i<2;i++) await page.getByRole('dialog').getByRole('button',{name:'Reset workspace'}).click();
  release();
  await failed;
  await expect(page.getByRole('button',{name:/Try an example/i})).toBeVisible();
  expect(await page.evaluate(()=>[sessionStorage.getItem('mentorfit.profile-draft.new'),localStorage.getItem('mentorfit.student-profile'),JSON.parse(localStorage.getItem('mentorfit.professors')||'[]')])).toEqual([null,null,[]]);
});

test('guest plans and optional feedback disclose only local counts', async ({page}) => {
  await page.route('**/api/auth/me', route => route.fulfill({json:{user:null,workspace:null,authConfig:{accountsEnabled:false,stripeBillingEnabled:false}}}));
  await page.setViewportSize({width:375,height:850});
  const stats = () => page.evaluate(()=>JSON.parse(localStorage.getItem('mentorfit.usage.v1') || 'null'));
  await page.goto('/');
  await page.getByRole('button',{name:'Plans',exact:true}).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText(/Save up to 40/)).toBeVisible();
  await expect(dialog.getByText(/Compare up to 4/)).toBeVisible();
  await expect(dialog.getByText(/premium|Stripe|upgrade with|month/i)).toHaveCount(0);
  expect(await dialog.evaluate(d=>d.scrollWidth-d.clientWidth)).toBe(0);
  await page.keyboard.press('Escape');
  expect(await stats()).toBeNull();
  const privacy = page.getByText('Privacy and usage statistics');
  await privacy.click();
  const consent = page.getByLabel('Keep local usage statistics');
  await consent.check();
  await page.getByRole('button',{name:'Try an example'}).click();
  await page.getByRole('button',{name:'View profile'}).first().click();
  await page.getByRole('main').getByRole('button',{name:'Yes',exact:true}).click();
  await page.getByRole('main').getByRole('button',{name:'Opportunities'}).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Save',exact:true}).first().click();
  const data = await stats();
  expect(data).toMatchObject({onboardingStarted:1,onboardingCompleted:1,discoveryStarted:1,
    resultInspected:1,useful:1,shortlistSaved:1,fundingOpened:1,partial:1,
    attemptedSources:4,successfulSources:3});
  await page.getByRole('button',{name:'Compare',exact:true,pressed:false}).first().click();
  await page.getByRole('button',{name:'Compare',exact:true,pressed:false}).first().click();
  await page.getByRole('button',{name:/compare 2 researchers/i}).click();
  await expect(page.getByRole('region',{name:'Application comparison'})).toBeVisible();
  await page.getByRole('navigation',{name:'Workspace'}).getByRole('button',{name:/^Shortlist/}).click();
  await page.getByText(/Manage application · Exploring/).first().click();
  await page.getByLabel('Private notes').fill('Private sensitive text');
  await page.getByLabel('Application stage').selectOption('Submitted');
  expect(await stats()).toMatchObject({compared:1,applicationCreated:1,submitted:1});
  expect(JSON.stringify(await stats())).not.toContain('Private');
  expect(Object.values(data).every(v=>typeof v==='number'||typeof v==='boolean')).toBe(true);
  await page.getByRole('button',{name:'Workspace menu'}).click();
  await privacy.click();
  await consent.uncheck();
  expect(await stats()).toBeNull();
  await page.reload();
  await page.getByRole('button', {name:'Return to workspace', exact:true}).click();
  await page.getByRole('button',{name:'View profile'}).first().click();
  await expect(page.getByRole('main').getByText(/useful research match/)).toHaveCount(0);
  expect(await stats()).toBeNull();
});

test('expired metrics are removed without clearing workspace', async ({page}) => {
  await openWorkspace(page);
  await page.evaluate(()=>localStorage.setItem('mentorfit.usage.v1', JSON.stringify({since:Date.now()-31*86400000})));
  await page.reload();
  await page.getByRole('button', {name:'Return to workspace', exact:true}).click();
  await expect(page.getByRole('button',{name:'View profile'})).toHaveCount(2);
  expect(await page.evaluate(()=>localStorage.getItem('mentorfit.usage.v1'))).toBeNull();
});

test('sign-out isolates A from empty B and restores A', async ({ page }) => {
  const empty = { studentProfile:null, professors:[], shortlistIds:[], comparisonIds:[], updatedAt:new Date(0).toISOString() };
  const accountA = { ...empty, studentProfile, professors:discoveredProfessors, shortlistIds:[discoveredProfessors[0].id] };
  let actor = 'A';
  const writes:string[] = [];
  await page.route('**/api/auth/me', r=>r.fulfill({json:{
    user:actor ? {id:actor,name:actor,plan:'free'} : null,
    workspace:actor==='A'?accountA:empty, authConfig:{accountsEnabled:true},
  }}));
  await page.route('**/api/auth/logout',r=>{actor=''; return r.fulfill({json:{ok:true}});});
  await page.route('**/api/workspace',r=>{
    writes.push(actor);
    return r.fulfill({json:{workspace:r.request().postDataJSON().workspace}});
  });
  await page.goto('/');
  await page.getByRole('button', {name:'Return to workspace', exact:true}).click();
  await page.getByRole('button',{name:'Workspace menu'}).click();
  await page.getByRole('button',{name:'Sign out'}).click();
  await expect(page.getByRole('button',{name:'Sign in',exact:true})).toBeVisible({timeout:3000});
  expect(await page.evaluate(()=>localStorage.getItem('mentorfit.student-profile'))).toBeNull();
  actor='B';
  await page.reload();
  await expect(page.getByRole('button',{name:'Try an example'})).toBeVisible();
  await page.waitForTimeout(1000); // Beyond the 700 ms autosave debounce.
  expect(writes).toEqual([]);
  await expect(page.getByText('Dr. Ada Memory')).toHaveCount(0);
  actor='A';
  await page.reload();
  await page.getByRole('button', {name:'Return to workspace', exact:true}).click();
  await expect(page.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
});

test('empty account does not silently adopt a guest workspace',async ({page})=>{
  await openWorkspace(page);
  const writes:string[]=[];
  await page.route('**/api/auth/me',r=>r.fulfill({json:{
    user:{id:'B',name:'B',plan:'free'},workspace:{updatedAt:new Date(0).toISOString()},authConfig:{accountsEnabled:true}
  }}));
  await page.route('**/api/workspace',r=>{
    writes.push(r.request().postDataJSON().ownerId);
    return r.fulfill({json:{workspace:r.request().postDataJSON().workspace}});
  });
  await page.reload();
  await expect(page.getByRole('button',{name:'Try an example'})).toBeVisible({timeout:3000});
  await page.waitForTimeout(1000);
  expect(writes).toEqual([]);
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('mentorfit.student-profile')!).id)).toBe(studentProfile.id);
});

test('a legacy account snapshot stays out of guest storage and another account', async ({page})=>{
  await openWorkspace(page);
  await page.evaluate(()=>localStorage.setItem('mentorfit.auth-user',JSON.stringify({id:'old-account'})));
  await page.reload();
  await expect(page.getByRole('button',{name:'Try an example'})).toBeVisible();
  await page.getByRole('button',{name:'Try an example'}).click();
  await page.getByRole('button',{name:'View profile'}).first().waitFor();
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('mentorfit.student-profile')!).id)).toBe(studentProfile.id);
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('mentorfit.guest.mentorfit.student-profile')!).name)).toBe('Example search');
  await page.route('**/api/auth/me',r=>r.fulfill({json:{user:{id:'new-account',name:'B',plan:'free'},workspace:null,authConfig:{accountsEnabled:true}}}));
  await page.reload();
  await expect(page.getByRole('button',{name:'Try an example'})).toBeVisible();
});

test('failed logout retains A and a tab change invalidates delayed saves', async ({page,context})=>{
  let actor='A';
  const remote={studentProfile, professors:discoveredProfessors, shortlistIds:[], comparisonIds:[],updatedAt:new Date(0).toISOString()};
  await page.route('**/api/auth/me',r=>r.fulfill({json:{user:{id:actor,name:actor,plan:'free'},workspace:actor==='A'?remote:null,authConfig:{accountsEnabled:true}}}));
  await page.route('**/api/auth/logout',r=>r.fulfill({status:503,json:{error:'Unavailable'}}));
  await page.goto('/');
  await page.getByRole('button', {name:'Return to workspace', exact:true}).click();
  await page.getByRole('button',{name:'Workspace menu'}).click();
  await page.getByRole('button',{name:'Sign out'}).click();
  await expect(page.getByText(/Sign-out could not be confirmed/)).toBeVisible();
  await expect(page.getByRole('button',{name:'View profile'})).toHaveCount(2);
  const other = await context.newPage();
  await other.goto('/');
  const writes:string[]=[];
  let release!:()=>void;
  const hold=new Promise<void>(resolve=>{release=resolve;});
  await page.route('**/api/workspace',async r=>{
    writes.push(r.request().postDataJSON().ownerId);
    await hold;
    await r.fulfill({json:{workspace:remote,user:{id:'A',name:'A',plan:'free'}}});
  });
  await page.getByRole('button',{name:'Save',exact:true}).first().click();
  await expect.poll(()=>writes).toEqual(['A']);
  actor='B';
  await other.evaluate(()=>localStorage.setItem('mentorfit.session-change','session-b'));
  await expect(page.getByRole('button',{name:'Try an example'})).toBeVisible();
  release();
  await expect(page.getByText('B',{exact:true})).toBeVisible();
  await page.waitForTimeout(900);
  expect(writes).toEqual(['A']);
});

test('saved research profiles persist and can be reused or forgotten', async ({page})=>{
  await openWorkspace(page);
  await page.getByRole('button',{name:'Research brief',exact:true}).click();
  await page.getByText(/Research profiles \(0\)/).click();
  await page.getByRole('button',{name:'Save current profile'}).click();
  await page.reload();
  await page.getByRole('button', {name:'Return to workspace', exact:true}).click();
  await page.getByRole('button',{name:'Research brief',exact:true}).click();
  await page.getByText(/Research profiles \(1\)/).click();
  const request = page.waitForRequest('**/api/discover-researchers');
  await page.getByRole('button',{name:/memory consolidation attention.*Psychology/}).click();
  expect((await request).postDataJSON().studentProfile.researchInterests).toBe(studentProfile.researchInterests);
  await page.getByRole('button',{name:'Research brief',exact:true}).click();
  await page.getByText(/Research profiles \(1\)/).click();
  await page.getByRole('button',{name:'Forget'}).click();
  await expect(page.getByText(/Research profiles \(0\)/)).toBeVisible();
});

test('weak research matches are opt-in and survive shortlisting', async ({page})=>{
  const weak=discoveredProfessors[1];
  await page.route('**/api/discover-researchers',route=>route.fulfill({json:{professors:[
    discoveredProfessors[0],
    {...weak,publications:weak.publications.map(p=>({...p,title:'Climate education',keywords:['climate education']}))},
  ]}}));
  await page.goto('/');
  await page.getByRole('button',{name:'Try an example'}).click();
  const toggle=page.getByLabel(/Explore additional research leads/);
  await expect(toggle).not.toBeChecked();
  await expect(page.locator('article')).toHaveCount(1);
  await toggle.check();
  const card=page.locator('article').filter({hasText:weak.fullName});
  await expect(card).toContainText('Weak match');
  await card.getByRole('button',{name:'Save',exact:true}).click();
  await toggle.uncheck();
  await expect(card).toHaveCount(0);
  await page.getByRole('navigation',{name:'Workspace'}).getByRole('button',{name:/Shortlist/}).click();
  await expect(card).toBeVisible();
});

for (const width of [375,1440]) test('Simplified navigation and constraints at '+width,async({page})=>{
  await page.setViewportSize({width,height:900});
  await openWorkspace(page,10);
  const query=page.getByLabel('Search researchers');
  await expect(query).toHaveValue(studentProfile.researchInterests);
  const cards=page.getByRole('article');
  if(width>1000) await expect(cards.nth(1)).toBeInViewport({ratio:.9});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  for(const i of [3,4]) await cards.nth(i).getByRole('button',{name:'Compare'}).click();
  const y=await page.evaluate(()=>window.scrollY);
  await page.getByRole('navigation',{name:'Workspace'}).getByRole('button',{name:/^Compare 2$/}).click();
  await expect(page.getByRole('table')).toBeVisible();
  await expect(cards).toHaveCount(0);
  await page.getByLabel('Hide identical rows').check();
  await expect(page.getByRole('rowheader',{name:'Recruiting'})).toHaveCount(0);
  await page.getByText('Return to discovery').click();
  await expect(query).toHaveValue(studentProfile.researchInterests);
  await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBeCloseTo(y,0);
  await page.route('**/api/discover-researchers',r=>r.fulfill({json:{professors:[]}}));
  await page.getByRole('button',{name:'Doctoral advisors'}).click();
  await expect(cards).toHaveCount(0);
  await page.getByRole('button',{name:/^Compare 2$/}).click();
  await page.getByText('Return to discovery').click();
  await expect(page.getByRole('button',{name:'Doctoral advisors'})).toHaveAttribute('aria-pressed','true');
});

test('keyboard and accessibility across profile sections, shortlist, comparison and preferences',async({page})=>{
  test.setTimeout(90000);
  await page.setViewportSize({width:375,height:812});
  await openWorkspace(page);
  const scan=async(label:string)=>{
    // A fading save notification briefly blends text and background during the contrast scan.
    await expect(page.locator('[data-sonner-toast]')).toHaveCount(0);
    const {violations}=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
    expect.soft(violations.map(v=>[v.id,v.nodes[0].target,v.nodes[0].failureSummary]),label).toEqual([]);
    expect.soft(await page.evaluate(()=>document.documentElement.scrollWidth),label).toBe(375);
  };
  const first=page.getByRole('article',{name:'Dr. Ada Memory'});
  await first.getByRole('button',{name:'Save',exact:true}).click();
  const trigger=first.getByRole('button',{name:'View profile'});
  await trigger.press('Enter');
  await scan('Overview');
  for(const name of ['Publications','Opportunities','Overview']){
    await page.getByRole('navigation',{name:'Researcher sections'}).getByRole('button',{name}).press('Enter');
    await expect(page.getByRole('region',{name,exact:true})).toBeFocused();
    if(name!=='Overview') await scan(name);
  }
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  for(const card of await page.getByRole('article').all()) await card.getByRole('button',{name:'Compare'}).click();
  await scan('Comparison tray');
  const nav=page.getByRole('navigation',{name:'Workspace'});
  for(const label of ['Shortlist','Research brief','Compare']){
    await (label==='Research brief'?page:nav).getByRole('button',{name:new RegExp('^'+label)}).press('Enter');
    await expect(page.getByRole('main')).toBeFocused();
    await scan(label);
  }
  const table=page.getByRole('table');
  await page.getByLabel('Show first').selectOption('Recruiting');
  await expect(table.getByRole('rowheader').first()).toHaveText('Recruiting');
  const link=table.getByRole('link',{name:'View profile for Dr. Ben Attention'});
  await link.press('Enter');
  await expect(page.getByRole('main',{name:/Ben Attention/})).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(link).toBeFocused();
  await expect(link).toBeInViewport({ratio:1});
  await expect(table.getByRole('rowheader').first()).toHaveText('Recruiting');
  await table.getByRole('button',{name:'Remove Dr. Ben Attention from comparison'}).click();
  await expect(table.getByRole('link')).toHaveCount(1);
});

for (const width of [375,1440]) test('hero walkthrough and live example at '+width,async({page})=>{
  await page.setViewportSize({width,height:812});
  await page.goto('/');
  const topic=page.locator('#quick-search-topic');
  await topic.fill('my original topic');
  await page.locator('#quick-search-country').selectOption('US');
  await page.getByRole('combobox',{name:'Method',exact:true}).selectOption('EEG');
  const nav=page.getByRole('button',{name:'How it works'});
  await nav.press('Enter');
  const guide=page.getByRole('dialog',{name:'How MentorFit works'});
  await expect(guide).toBeVisible();
  expect(await guide.evaluate(n=>n.scrollWidth-n.clientWidth)).toBe(0);
  await page.keyboard.press('Escape');
  await expect(nav).toBeFocused();
  await expect(topic).toHaveValue('my original topic');
  const illustration=page.getByRole('button',{name:'See an example search'});
  await illustration.click();
  await guide.getByText('Return to my search').click();
  await expect(illustration).toBeFocused();
  await illustration.click();
  const request=page.waitForRequest('**/api/discover-researchers');
  await guide.getByRole('button',{name:/Search for gambling/}).click();
  expect((await request).postDataJSON().studentProfile).toMatchObject({researchInterests:'gambling decision neuroscience',methods:['EEG'],preferredCountries:['US']});
  await expect(page.getByLabel('Search researchers')).toHaveValue('gambling decision neuroscience');
});

test('hero topic buttons start a search with the selected preferences',async({page})=>{
  await page.goto('/');
  await page.locator('#quick-search-country').selectOption('CA');
  await page.getByRole('combobox',{name:'Method',exact:true}).selectOption('Survey Methods');
  const request=page.waitForRequest('**/api/discover-researchers');
  await page.getByRole('button',{name:'Public health',exact:true}).click();
  expect((await request).postDataJSON().studentProfile).toMatchObject({researchInterests:'Public health',preferredCountries:['CA'],methods:['Survey Methods']});
});

test('rotating the field gallery preserves search preferences',async({page})=>{
  await page.goto('/');
  await page.locator('#quick-search-country').selectOption('US');
  await page.getByRole('combobox',{name:'Method',exact:true}).selectOption('Survey Methods');
  await page.getByRole('button',{name:'Next fields'}).click();
  const request=page.waitForRequest('**/api/discover-researchers');
  await page.getByRole('button',{name:'Climate science',exact:true}).click();
  expect((await request).postDataJSON().studentProfile).toMatchObject({researchInterests:'Climate science',preferredCountries:['US'],methods:['Survey Methods']});
});

test('workbench keeps discovery in view while switching researchers and undoing removal',async ({page})=>{
  await openWorkspace(page,10);
  const pane=page.getByRole('complementary');
  const cards=page.getByRole('article');
  const first=cards.first();
  await expect(page.getByRole('navigation',{name:'Workspace'}).getByRole('button')).toHaveCount(3);
  await first.getByRole('button',{name:'View profile'}).press('ArrowDown');
  await expect(pane).toHaveAccessibleName(/Ben Attention/);
  await expect(cards.nth(1).getByRole('button',{name:'View profile'})).toBeFocused();
  await cards.last().getByRole('button',{name:'View profile'}).click();
  await expect(page.getByLabel('Search researchers')).toBeInViewport();
  await expect(pane.getByRole('heading').first()).toBeInViewport();
  await page.getByLabel('Recruiting status').selectOption('Open');
  await expect(cards).toHaveCount(0);
  await page.getByLabel('Recruiting status').selectOption('Unknown');
  await expect(cards).toHaveCount(10);
  await first.getByRole('button',{name:'Save',exact:true}).click();
  await first.getByRole('button',{name:'Saved',exact:true}).click();
  await page.getByRole('button',{name:'Undo'}).click();
  await expect(first.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
});

test('undo restores shortlist notes and the brief returns to the same list',async ({page})=>{
  await openWorkspace(page);
  await page.getByRole('article').first().getByRole('button',{name:'Save',exact:true}).click();
  await page.getByRole('button',{name:'Shortlist 1'}).click();
  await page.getByText(/Manage application · Exploring/).click();
  await page.getByLabel('Private notes').fill('Follow up on the latest study');
  page.once('dialog',dialog=>dialog.accept());
  await page.getByRole('button',{name:'Saved',exact:true}).click();
  await page.getByRole('button',{name:'Undo'}).click();
  await page.getByRole('button',{name:'Research brief'}).click();
  await page.getByRole('button',{name:'Cancel editing'}).click();
  await page.getByText(/Manage application · Exploring/).click();
  await expect(page.getByLabel('Private notes')).toHaveValue('Follow up on the latest study');
});

test('doctoral evidence recovery keeps the topic and country on a phone',async({page})=>{
  await page.setViewportSize({width:375,height:812});
  const sent: {researchInterests:string;doctoralOnly?:boolean;preferredCountries:string[]}[]=[];
  await page.route('**/api/discover-researchers',route=>{
    const p=route.request().postDataJSON().studentProfile;
    sent.push(p);
    return route.fulfill({json:{professors:p.doctoralOnly?[]:[{...discoveredProfessors[0],countryCode:'US',country:'United States'}]}});
  });
  await page.goto('/');
  const form=page.getByRole('form',{name:'Quick advisor search'});
  await form.getByLabel('Country').selectOption('US');
  await form.getByRole('textbox').fill('working memory');
  await form.getByRole('textbox').press('Enter');
  await expect(page.getByRole('article').first()).toBeVisible();
  await page.getByRole('button',{name:'Doctoral advisors',exact:true}).click();
  await page.getByRole('button',{name:'Include unverified roles'}).click();
  await expect(page.getByRole('article').first()).toBeVisible();
  expect(sent.at(-1)).toMatchObject({researchInterests:'working memory',preferredCountries:['US'],doctoralOnly:false});
});

test('returning visitors land on home and can resume a saved search', async ({page}) => {
  await page.goto('/');
  await page.getByRole('button', {name:'Try an example'}).click();
  await page.getByText('Saved searches (0)').click();
  await page.getByRole('button', {name:'Save current search'}).click();
  await expect(page.getByText('Saved searches (1)')).toBeVisible();
  const query = await page.getByLabel('Search researchers', {exact:true}).inputValue();
  await page.reload();
  await expect(page.getByRole('form', {name:'Quick advisor search'})).toBeVisible();
  await page.getByRole('button', {name:'Return to workspace'}).click();
  await expect(page.getByLabel('Search researchers', {exact:true})).toHaveValue(query);
  await expect(page.getByText('Saved searches (1)')).toBeVisible();
  await expect(page.getByRole('article').first()).toBeVisible();
});
