import { randomBytes, randomUUID } from 'node:crypto';
import { Pool } from 'pg';

import type { SubscriptionStatus, WorkspaceState } from '../../../src/types.js';
import { clone, createEmptyWorkspace, normalizeEmail, SESSION_TTL_MS } from './shared.js';
import type { ApiCacheRecord, PersistenceDriver, StoredUser } from './types.js';

let pool: Pool | null = null;

function getPool() {
  if (!pool) {
    if (!process.env.DATABASE_URL) {
      throw new Error('PERSISTENCE_DRIVER=postgres requires DATABASE_URL.');
    }

    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
    });
  }

  return pool;
}

function rowToUser(row: any): StoredUser {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    passwordHash: row.password_hash ?? undefined,
    googleSubject: row.google_subject ?? undefined,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
    plan: row.plan,
    subscriptionStatus: row.subscription_status,
    stripeCustomerId: row.stripe_customer_id ?? undefined,
    stripeSubscriptionId: row.stripe_subscription_id ?? undefined,
    workspace: row.workspace_state ?? createEmptyWorkspace(),
  };
}

async function queryUser(sql: string, params: unknown[]) {
  const result = await getPool().query(sql, params);
  return result.rows[0] ? rowToUser(result.rows[0]) : null;
}

async function upsertWorkspace(userId: string, workspace: WorkspaceState) {
  await getPool().query(
    `insert into workspaces (user_id, state, updated_at)
     values ($1, $2::jsonb, now())
     on conflict (user_id)
     do update set state = excluded.state, updated_at = now()`,
    [userId, JSON.stringify(workspace)],
  );
}

export function createPostgresPersistenceDriver(): PersistenceDriver {
  const driver: PersistenceDriver = {
    name: 'postgres',
    initialize: async () => {
      await getPool().query('select 1');
    },
    findUserByEmail: async (email) => queryUser(
      `select users.*, workspaces.state as workspace_state
       from users
       left join workspaces on workspaces.user_id = users.id
       where users.email = $1`,
      [normalizeEmail(email)],
    ),
    findUserById: async (userId) => queryUser(
      `select users.*, workspaces.state as workspace_state
       from users
       left join workspaces on workspaces.user_id = users.id
       where users.id = $1`,
      [userId],
    ),
    findUserByGoogleSubject: async (googleSubject) => queryUser(
      `select users.*, workspaces.state as workspace_state
       from users
       left join workspaces on workspaces.user_id = users.id
       where users.google_subject = $1`,
      [googleSubject],
    ),
    findUserByStripeCustomerId: async (stripeCustomerId) => queryUser(
      `select users.*, workspaces.state as workspace_state
       from users
       left join workspaces on workspaces.user_id = users.id
       where users.stripe_customer_id = $1`,
      [stripeCustomerId],
    ),
    createPasswordUser: async ({ email, name, passwordHash }) => {
      const normalizedEmail = normalizeEmail(email);
      const client = await getPool().connect();
      try {
        await client.query('begin');
        const userResult = await client.query(
          `insert into users (id, email, name, password_hash, plan, subscription_status)
           values ($1, $2, $3, $4, 'free', 'inactive')
           returning *`,
          [randomUUID(), normalizedEmail, name.trim(), passwordHash],
        );
        await client.query('insert into workspaces (user_id, state) values ($1, $2::jsonb)', [
          userResult.rows[0].id,
          JSON.stringify(createEmptyWorkspace()),
        ]);
        await client.query('commit');
        return rowToUser({ ...userResult.rows[0], workspace_state: createEmptyWorkspace() });
      } catch (error: any) {
        await client.query('rollback');
        if (error?.code === '23505') {
          throw new Error('An account with that email already exists.');
        }
        throw error;
      } finally {
        client.release();
      }
    },
    upsertGoogleUser: async ({ email, name, googleSubject }) => {
      const normalizedEmail = normalizeEmail(email);
      const existing = await queryUser(
        `select users.*, workspaces.state as workspace_state
         from users
         left join workspaces on workspaces.user_id = users.id
         where users.google_subject = $1 or users.email = $2
         order by case when users.google_subject = $1 then 0 else 1 end
         limit 1`,
        [googleSubject, normalizedEmail],
      );

      if (existing) {
        return driver.updateUser(existing.id, (user) => {
          user.email = normalizedEmail;
          user.name = name.trim() || user.name;
          user.googleSubject = googleSubject;
        }) as Promise<StoredUser>;
      }

      const id = randomUUID();
      const workspace = createEmptyWorkspace();
      await getPool().query(
        `with inserted_user as (
          insert into users (id, email, name, google_subject, plan, subscription_status)
          values ($1, $2, $3, $4, 'free', 'inactive')
          returning *
        )
        insert into workspaces (user_id, state)
        select id, $5::jsonb from inserted_user`,
        [id, normalizedEmail, name.trim() || normalizedEmail.split('@')[0], googleSubject, JSON.stringify(workspace)],
      );
      return (await driver.findUserById(id)) as StoredUser;
    },
    updateUser: async (userId, mutator) => {
      const existing = await driver.findUserById(userId);
      if (!existing) {
        return null;
      }

      const updated = clone(existing);
      mutator(updated);
      await getPool().query(
        `update users
         set email = $2,
             name = $3,
             password_hash = $4,
             google_subject = $5,
             plan = $6,
             subscription_status = $7,
             stripe_customer_id = $8,
             stripe_subscription_id = $9,
             updated_at = now()
         where id = $1`,
        [
          userId,
          normalizeEmail(updated.email),
          updated.name,
          updated.passwordHash ?? null,
          updated.googleSubject ?? null,
          updated.plan,
          updated.subscriptionStatus,
          updated.stripeCustomerId ?? null,
          updated.stripeSubscriptionId ?? null,
        ],
      );
      return driver.findUserById(userId);
    },
    createSession: async (userId) => {
      const token = randomBytes(32).toString('hex');
      const createdAt = new Date();
      const expiresAt = new Date(createdAt.getTime() + SESSION_TTL_MS);
      await getPool().query(
        'insert into sessions (token, user_id, created_at, expires_at) values ($1, $2, $3, $4)',
        [token, userId, createdAt.toISOString(), expiresAt.toISOString()],
      );
      return token;
    },
    deleteSession: async (token) => {
      await getPool().query('delete from sessions where token = $1', [token]);
    },
    findUserBySessionToken: async (token) => {
      await getPool().query('delete from sessions where expires_at <= now()');
      return queryUser(
        `select users.*, workspaces.state as workspace_state
         from sessions
         join users on users.id = sessions.user_id
         left join workspaces on workspaces.user_id = users.id
         where sessions.token = $1 and sessions.expires_at > now()`,
        [token],
      );
    },
    getWorkspace: async (userId) => {
      const result = await getPool().query('select state from workspaces where user_id = $1', [userId]);
      return clone(result.rows[0]?.state ?? createEmptyWorkspace());
    },
    saveWorkspace: async (userId, workspace, expected) => {
      const user = await driver.findUserById(userId);
      if (!user) {
        return null;
      }
      if (expected === undefined) await upsertWorkspace(userId, workspace);
      else {
        const update = await getPool().query(
          `update workspaces set state = $2::jsonb, updated_at = now()
           where user_id = $1 and state->>'updatedAt' = $3`, [userId, JSON.stringify(workspace), expected]);
        if (!update.rowCount) throw new Error('WORKSPACE_CONFLICT');
      }
      await getPool().query('update users set updated_at = now() where id = $1', [userId]);
      return clone(workspace);
    },
    readApiCache: async (source, inputHash) => {
      const result = await getPool().query(
        `select source, input_hash, payload, created_at, expires_at, status, error
         from api_cache
         where source = $1 and input_hash = $2 and expires_at > now()`,
        [source, inputHash],
      );
      const row = result.rows[0];
      if (!row) {
        return null;
      }

      return {
        source: row.source,
        inputHash: row.input_hash,
        payload: row.payload,
        createdAt: new Date(row.created_at).toISOString(),
        expiresAt: new Date(row.expires_at).toISOString(),
        status: row.status,
        error: row.error ?? undefined,
      };
    },
    writeApiCache: async (record) => {
      await getPool().query(
        `insert into api_cache (source, input_hash, payload, created_at, expires_at, status, error)
         values ($1, $2, $3::jsonb, $4, $5, $6, $7::jsonb)
         on conflict (source, input_hash)
         do update set payload = excluded.payload,
                       created_at = excluded.created_at,
                       expires_at = excluded.expires_at,
                       status = excluded.status,
                       error = excluded.error`,
        [
          record.source,
          record.inputHash,
          JSON.stringify(record.payload),
          record.createdAt,
          record.expiresAt,
          record.status,
          record.error ? JSON.stringify(record.error) : null,
        ],
      );
    },
  };

  return driver;
}

export type { SubscriptionStatus, WorkspaceState };
