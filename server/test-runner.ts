import test from 'node:test';
import assert from 'node:assert';
import { handleWebhookEvent } from './services/billing';

const BASE_URL = process.env.TEST_APP_URL || 'http://localhost:3000';

console.log('====================================================');
console.log('       MENTORFIT E2E API INTEGRATION TESTS          ');
console.log('====================================================');
console.log(`Target URL: ${BASE_URL}\n`);

// Helper to construct a random email
const randomEmail = () => `test-student-${Math.random().toString(36).substring(2, 11)}@example.com`;

// Helper to parse cookies from headers
function getSessionCookie(headers: Headers): string | null {
  const setCookie = headers.get('set-cookie');
  if (!setCookie) return null;
  const match = setCookie.match(/mentorfit_session=([^;]+)/);
  return match ? match[1] : null;
}

function getSetCookie(headers: Headers): string {
  return headers.get('set-cookie') ?? '';
}

test('MentorFit E2E Suite', async (t) => {
  let sessionToken: string | null = null;
  const email = randomEmail();
  const password = 'Password123!';
  let ownerId = '';
  let workspace: any = null;

  // 1. Health check
  await t.test('GET /api/health should return ok', async () => {
    const res = await fetch(`${BASE_URL}/api/health`);
    assert.strictEqual(res.status, 200, 'Health check should be 200');
    const data = await res.json();
    assert.strictEqual(data.status, 'ok', 'Health status should be ok');
  });

  // 2. Auth Sign Up
  await t.test('POST /api/auth/signup should create user and set cookie', async () => {
    const res = await fetch(`${BASE_URL}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Test Student',
        email,
        password,
      }),
    });

    assert.strictEqual(res.status, 201, 'Signup status should be 201');
    const data = await res.json();
    assert.ok(data.user, 'Response should contain user');
    assert.strictEqual(data.user.email, email.toLowerCase(), 'Email should match');
    assert.strictEqual(data.user.plan, 'free', 'New user should be on Free plan');

    sessionToken = getSessionCookie(res.headers);
    assert.ok(sessionToken, 'Should receive session cookie');
    const setCookie = getSetCookie(res.headers);
    assert.match(setCookie, /HttpOnly/i, 'Session cookie should be HttpOnly');
    assert.match(setCookie, /SameSite=Lax/i, 'Session cookie should use SameSite=Lax by default');
    if (process.env.TEST_EXPECT_SECURE_COOKIE === 'true') {
      assert.match(setCookie, /Secure/i, 'Production session cookie should be Secure');
    }
    ownerId = data.user.id;
    workspace = data.workspace;
    assert.ok(workspace, 'Should return initial empty workspace');
  });

  // 3. Authenticated Identity (Me)
  await t.test('GET /api/auth/me should return authenticated user details', async () => {
    assert.ok(sessionToken, 'Requires active session');

    const res = await fetch(`${BASE_URL}/api/auth/me`, {
      headers: {
        'Cookie': `mentorfit_session=${sessionToken}`,
      },
    });

    assert.strictEqual(res.status, 200, 'Auth me status should be 200');
    const data = await res.json();
    assert.ok(data.user, 'Should contain user');
    assert.strictEqual(data.user.email, email.toLowerCase());
  });

  await t.test('malformed session cookies should fail closed without crashing the API', async () => {
    const res = await fetch(`${BASE_URL}/api/auth/me`, {
      headers: {
        'Cookie': 'mentorfit_session=%E0%A4%A',
      },
    });

    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.user, null);
  });

  await t.test('workspace APIs should reject unauthenticated and malformed requests safely', async () => {
    const unauthenticated = await fetch(`${BASE_URL}/api/workspace`);
    assert.strictEqual(unauthenticated.status, 401, 'GET workspace without a session should be 401');

    const malformed = await fetch(`${BASE_URL}/api/workspace`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Cookie': `mentorfit_session=${sessionToken}`,
      },
      body: JSON.stringify({ workspace: null }),
    });
    assert.strictEqual(malformed.status, 400, 'Malformed workspace payload should be rejected');

    const malformedProfessor = await fetch(`${BASE_URL}/api/workspace`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Cookie': `mentorfit_session=${sessionToken}`,
      },
      body: JSON.stringify({
        workspace: {
          studentProfile: null,
          professors: [{}],
          matches: [],
          discoveryMeta: null,
          shortlistIds: [],
          comparisonIds: [],
          updatedAt: new Date().toISOString(),
        },
      }),
    });
    assert.strictEqual(malformedProfessor.status, 400, 'Malformed professor records should be rejected');
  });

  await t.test('workspace rejects five comparison ids instead of silently evicting a selection', async () => {
    const res = await fetch(BASE_URL + '/api/workspace', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: `mentorfit_session=${sessionToken}` },
      body: JSON.stringify({ workspace: { ...workspace, comparisonIds: ['1', '2', '3', '4', '5'] } }),
    });
    assert.equal(res.status, 400);
  });

  await t.test('oversized workspace payloads should fail safely', async () => {
    assert.ok(sessionToken, 'Requires active session');

    const res = await fetch(`${BASE_URL}/api/workspace`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Cookie': `mentorfit_session=${sessionToken}`,
      },
      body: JSON.stringify({ workspace: { extra: 'x'.repeat(1_200_000) } }),
    });

    assert.strictEqual(res.status, 413, 'Oversized workspace payload should be rejected');
    const data = await res.json();
    assert.ok(data.error, 'Oversized payload should return a safe error message');
  });

  // 4. Update Student Profile
  const sampleStudentProfile = {
    id: 'neuroscience-student-test',
    name: 'Test Student',
    field: 'Cognitive Neuroscience',
    researchInterests: 'memory consolidation, brain network activity, electroencephalography sleep patterns',
    methods: ['EEG', 'fMRI', 'Computational Modeling'],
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
  };

  await t.test('PUT /api/workspace should save student profile', async () => {
    assert.ok(sessionToken, 'Requires active session');
    assert.ok(workspace, 'Requires workspace');

    workspace.studentProfile = sampleStudentProfile;

    const res = await fetch(`${BASE_URL}/api/workspace`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Cookie': `mentorfit_session=${sessionToken}`,
      },
      body: JSON.stringify({ workspace, ownerId }),
    });

    assert.strictEqual(res.status, 200, 'PUT workspace status should be 200');
    const data = await res.json();
    assert.ok(data.workspace, 'Should return updated workspace');
    assert.deepStrictEqual(data.workspace.studentProfile.methods, ['EEG', 'fMRI', 'Computational Modeling']);
    workspace = data.workspace;
  });

  await t.test('stale workspace write cannot overwrite another session', async () => {
    const headers = { 'Content-Type': 'application/json', Cookie: `mentorfit_session=${sessionToken}` };
    const stale = { ...workspace, studentProfile: null, updatedAt: new Date(0).toISOString() };
    const response = await fetch(BASE_URL + '/api/workspace', {
      method: 'PUT', headers, body: JSON.stringify({ workspace: stale, ownerId }),
    });
    assert.equal(response.status, 409);
    const check = await fetch(BASE_URL + '/api/workspace', { headers });
    assert.deepEqual((await check.json()).workspace, workspace);
  });

  // 5. Discover Academic Professors (Free Tier Limits)
  await t.test('POST /api/discover-researchers should enforce free-tier slice limit (10 max)', async () => {
    assert.ok(sessionToken, 'Requires active session');

    const res = await fetch(`${BASE_URL}/api/discover-researchers`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Cookie': `mentorfit_session=${sessionToken}`,
      },
      body: JSON.stringify({
        studentProfile: sampleStudentProfile,
      }),
    });

    assert.strictEqual(res.status, 200, 'Discovery status should be 200');
    const data = await res.json();
    assert.ok(Array.isArray(data.professors), 'Should return professors array');
    assert.ok(data.professors.length <= 10, `Professors returned (${data.professors.length}) should be capped at 10 on Free plan`);
  });

  await t.test('manual ingest should reject malformed URLs safely', async () => {
    assert.ok(sessionToken, 'Requires active session');

    const res = await fetch(`${BASE_URL}/api/ingest-profile`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Cookie': `mentorfit_session=${sessionToken}`,
      },
      body: JSON.stringify({
        url: 'not a url',
        studentProfile: sampleStudentProfile,
      }),
    });

    assert.strictEqual(res.status, 400, 'Malformed manual ingest URL should be rejected');
    const data = await res.json();
    assert.ok(data.error, 'Malformed ingest should return a safe error message');
  });

  // 6. Manual Ingestion Limits (3 Ingestions Max on Free Plan)
  await t.test('POST /api/ingest-profile and PUT /api/workspace should enforce manual limit of 3', async () => {
    assert.ok(sessionToken, 'Requires active session');
    assert.ok(workspace, 'Requires workspace');

    // Ingest 3 professors and save them to workspace
    const mockUrls = [
      'https://university.edu/faculty/alice-nguyen',
      'https://university.edu/faculty/brenda-patel',
      'https://university.edu/faculty/carlos-rivera',
    ];

    for (let i = 0; i < mockUrls.length; i++) {
      const ingestRes = await fetch(`${BASE_URL}/api/ingest-profile`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Cookie': `mentorfit_session=${sessionToken}`,
        },
        body: JSON.stringify({
          url: mockUrls[i],
          studentProfile: sampleStudentProfile,
        }),
      });

      assert.strictEqual(ingestRes.status, 200, `Ingestion ${i + 1} should succeed`);
      const ingestData = await ingestRes.json();
      assert.ok(ingestData.professor, 'Should return professor preview');

      // Add to workspace professors array
      const newProf = {
        ...ingestData.professor,
        profileOrigin: 'user', // Marked as user manual ingestion
      };
      workspace.professors.push(newProf);

      // PUT workspace back to save state
      const putRes = await fetch(`${BASE_URL}/api/workspace`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Cookie': `mentorfit_session=${sessionToken}`,
        },
        body: JSON.stringify({ workspace, ownerId }),
      });
      assert.strictEqual(putRes.status, 200, `PUT workspace after ingestion ${i + 1} should succeed`);
      const putData = await putRes.json();
      workspace = putData.workspace;
    }

    // Verify 3 manual professors are in workspace
    const manualProfs = workspace.professors.filter((p: any) => p.profileOrigin === 'user');
    assert.strictEqual(manualProfs.length, 3, 'Should have exactly 3 manual professors in workspace');

    // 4th Ingestion should be blocked by plan limit!
    const blockedRes = await fetch(`${BASE_URL}/api/ingest-profile`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Cookie': `mentorfit_session=${sessionToken}`,
      },
      body: JSON.stringify({
        url: 'https://university.edu/faculty/diana-kim',
        studentProfile: sampleStudentProfile,
      }),
    });

    assert.strictEqual(blockedRes.status, 403, '4th manual ingestion should be rejected with 403 Forbidden');
    const blockedData = await blockedRes.json();
    assert.strictEqual(blockedData.code, 'PLAN_LIMIT_REACHED', 'Should return PLAN_LIMIT_REACHED error code');
    assert.ok(blockedData.error.includes('limit of 3'), 'Error message should refer to the limit');
  });

  await t.test('workspace ownership should be scoped to the session user', async () => {
    const otherEmail = randomEmail();
    const signupRes = await fetch(`${BASE_URL}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Other Student',
        email: otherEmail,
        password,
      }),
    });
    assert.strictEqual(signupRes.status, 201, 'Second signup status should be 201');
    const otherSessionToken = getSessionCookie(signupRes.headers);
    assert.ok(otherSessionToken, 'Second user should receive a session cookie');

    for (const expectedOwner of [ownerId, undefined]) {
      const crossAccount = await fetch(BASE_URL + '/api/workspace', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: 'mentorfit_session=' + otherSessionToken },
        body: JSON.stringify({ ownerId: expectedOwner, workspace: {
          ...workspace, updatedAt: new Date(0).toISOString(),
        } }),
      });
      assert.equal(crossAccount.status, 409);
      assert.match((await crossAccount.json()).error, /Account changed/);
    }
    const otherWorkspaceRes = await fetch(`${BASE_URL}/api/workspace`, {
      headers: {
        'Cookie': `mentorfit_session=${otherSessionToken}`,
      },
    });
    assert.strictEqual(otherWorkspaceRes.status, 200, 'Second user can read their own workspace');
    const otherWorkspaceData = await otherWorkspaceRes.json();
    assert.notDeepStrictEqual(
      otherWorkspaceData.workspace.studentProfile,
      sampleStudentProfile,
      'Second user should not see the first user workspace state',
    );
  });

  await t.test('Stripe checkout should fail safely when config is missing', async () => {
    assert.ok(sessionToken, 'Requires active session');

    const res = await fetch(`${BASE_URL}/api/billing/create-checkout-session`, {
      method: 'POST',
      headers: {
        'Cookie': `mentorfit_session=${sessionToken}`,
      },
    });

    if (!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_PRICE_ID) {
      assert.strictEqual(res.status, 400, 'Missing Stripe config should fail safely');
      const data = await res.json();
      assert.match(data.error, /Stripe billing is not configured/i);
    } else {
      assert.ok([200, 400].includes(res.status), 'Configured Stripe checkout should return a controlled response');
    }
  });

  await t.test('Stripe webhook should reject invalid signatures and duplicate events should be idempotent', async () => {
    const res = await fetch(`${BASE_URL}/api/billing/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'stripe-signature': 'invalid-signature',
      },
      body: JSON.stringify({ id: 'evt_invalid', type: 'checkout.session.completed' }),
    });

    assert.strictEqual(res.status, 400, 'Invalid webhook signature should be rejected');

    const first = await handleWebhookEvent({
      id: 'evt_duplicate_unit_test',
      type: 'unhandled.test',
      data: { object: {} },
    } as any);
    const second = await handleWebhookEvent({
      id: 'evt_duplicate_unit_test',
      type: 'unhandled.test',
      data: { object: {} },
    } as any);

    assert.strictEqual(first.duplicate, false, 'First webhook event should process');
    assert.strictEqual(second.duplicate, true, 'Duplicate webhook event should be ignored');
  });

  // 7. Verify Readiness Report
  await t.test('GET /api/readiness should return complete diagnostics', async () => {
    const res = await fetch(`${BASE_URL}/api/readiness`);
    assert.strictEqual(res.status, 200, 'Readiness status should be 200');
    const data = await res.json();
    assert.ok(data.summary, 'Readiness report should have summary');
    assert.ok(data.categories, 'Readiness report should have categories');
    assert.ok(data.diagnostics?.session, 'Readiness should include session diagnostics');
    assert.ok(data.diagnostics?.database, 'Readiness should include database diagnostics');
    assert.ok(Array.isArray(data.launchBlockers), 'Readiness should include launch blockers');
  });
});

test('missing API routes return correlated JSON', async () => {
  const response = await fetch(BASE_URL + '/api/missing');
  assert.equal(response.status, 404);
  assert.match(response.headers.get('content-type') ?? '', /application\/json/);
  const body = await response.json();
  assert.ok(body.requestId);
  assert.equal(body.requestId, response.headers.get('x-request-id'));
  assert.equal(body.code, 'NOT_FOUND');
});
