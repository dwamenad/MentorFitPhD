import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';

export const REQUIRED_TABLES = [
  'users',
  'sessions',
  'workspaces',
  'student_profiles',
  'professors',
  'professor_sources',
  'professor_publications',
  'matches',
  'match_audits',
  'shortlists',
  'comparison_sets',
  'discovery_runs',
  'manual_ingests',
  'api_cache',
] as const;

function createPool() {
  if (!process.env.DATABASE_URL?.trim()) {
    throw new Error('DATABASE_URL is required for Postgres verification.');
  }

  return new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
  });
}

export async function checkPostgresStatus() {
  const pool = createPool();

  try {
    await pool.query('select 1');
    const tableResult = await pool.query<{ table_name: string }>(
      `select table_name
       from information_schema.tables
       where table_schema = 'public'
       and table_name = any($1::text[])`,
      [REQUIRED_TABLES],
    );
    const existingTables = tableResult.rows.map((row) => row.table_name);
    const missingTables = REQUIRED_TABLES.filter((table) => !existingTables.includes(table));

    return {
      ok: missingTables.length === 0,
      connected: true,
      requiredTables: REQUIRED_TABLES.length,
      existingTables: existingTables.length,
      missingTables,
    };
  } finally {
    await pool.end();
  }
}

export async function runPostgresSmoke() {
  const pool = createPool();
  const userId = `mentorfit_smoke_${randomUUID()}`;
  const profileId = `${userId}_profile`;
  const professorId = `${userId}_professor`;
  const matchId = `${userId}_match`;

  const workspaceState = {
    studentProfile: {
      id: profileId,
      name: 'MentorFit Smoke Test',
      field: 'Public Health / Health Policy',
      researchInterests: 'implementation science and policy evaluation',
      methods: ['Survey Methods'],
      preferredCountries: ['US'],
      careerGoal: 'Academic',
      preferences: {
        topicOverlap: 25,
        methodsOverlap: 20,
        trajectory: 15,
        activity: 10,
        network: 10,
        mentorship: 10,
        careerAlignment: 10,
      },
    },
    professors: [],
    matches: [],
    discoveryMeta: null,
    shortlistIds: [],
    comparisonIds: [],
    updatedAt: new Date().toISOString(),
  };

  const identityResolution = {
    confidence: 'high',
    matchedSources: ['openalex', 'orcid'],
    identifiers: { openAlexId: 'A0000000000', orcidId: '0000-0000-0000-0000' },
    evidence: ['Smoke test identity payload preserved.'],
    warnings: [],
    possibleDuplicateIds: [],
  };

  const scoreAudit = {
    scoreVersion: 'smoke-test',
    weightedInputs: [
      {
        dimension: 'topic',
        rawScore: 90,
        weight: 0.25,
        weightedContribution: 22.5,
        evidence: ['Smoke test score audit payload preserved.'],
        caveats: [],
      },
    ],
    missingEvidence: [],
    sourceAgreement: ['Smoke source agreement.'],
    sourceConflicts: [],
    finalReason: 'Smoke test verifies JSONB preservation.',
    manualVerificationSuggestions: ['Clean up smoke records.'],
  };

  const client = await pool.connect();

  try {
    await client.query('begin');
    await client.query(
      `insert into users (id, email, name, password_hash, plan, subscription_status)
       values ($1, $2, $3, $4, 'free', 'inactive')`,
      [userId, `${userId}@example.invalid`, 'MentorFit Smoke Test', 'smoke-test-hash'],
    );
    await client.query('insert into workspaces (user_id, state) values ($1, $2::jsonb)', [
      userId,
      JSON.stringify(workspaceState),
    ]);
    await client.query(
      `insert into professors (id, user_id, identity_resolution, source_summary, urls, profile)
       values ($1, $2, $3::jsonb, $4::jsonb, $5::jsonb, $6::jsonb)`,
      [
        professorId,
        userId,
        JSON.stringify(identityResolution),
        JSON.stringify({ summary: 'Smoke source summary' }),
        JSON.stringify({ faculty: 'https://example.invalid/faculty/smoke' }),
        JSON.stringify({ id: professorId, fullName: 'Dr. Smoke Test' }),
      ],
    );
    await client.query(
      `insert into matches (id, user_id, professor_id, result)
       values ($1, $2, $3, $4::jsonb)`,
      [
        matchId,
        userId,
        professorId,
        JSON.stringify({ professorId, fitScore: 90, evidenceConfidenceScore: 88, scoreAudit }),
      ],
    );
    await client.query(
      'insert into match_audits (id, match_id, score_audit) values ($1, $2, $3::jsonb)',
      [`${matchId}_audit`, matchId, JSON.stringify(scoreAudit)],
    );

    const loaded = await client.query(
      `select workspaces.state,
              professors.identity_resolution,
              match_audits.score_audit
       from users
       join workspaces on workspaces.user_id = users.id
       join professors on professors.user_id = users.id
       join matches on matches.user_id = users.id
       join match_audits on match_audits.match_id = matches.id
       where users.id = $1`,
      [userId],
    );

    if (loaded.rowCount !== 1) {
      throw new Error('Postgres smoke failed to reload temporary records.');
    }
    if (loaded.rows[0].identity_resolution?.confidence !== 'high') {
      throw new Error('Postgres smoke failed to preserve identityResolution JSON.');
    }
    if (loaded.rows[0].score_audit?.scoreVersion !== 'smoke-test') {
      throw new Error('Postgres smoke failed to preserve scoreAudit JSON.');
    }
    if (loaded.rows[0].state?.studentProfile?.id !== profileId) {
      throw new Error('Postgres smoke failed to preserve workspace JSON.');
    }

    await client.query('commit');
    return {
      ok: true,
      userId,
      verifiedJsonFields: ['workspace.state', 'professors.identity_resolution', 'match_audits.score_audit'],
    };
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    await client.query('delete from users where id = $1 or id like $2', [userId, 'mentorfit_smoke_%']).catch(() => undefined);
    client.release();
    await pool.end();
  }
}
