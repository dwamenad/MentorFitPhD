import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';

const STARTUP_TIMEOUT_MS = 30_000;
const POLL_INTERVAL_MS = 150;

async function findAvailablePort() {
  return new Promise<number>((resolve, reject) => {
    const probe = createServer();

    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address();
      if (!address || typeof address === 'string') {
        probe.close(() => reject(new Error('Unable to allocate an API test port.')));
        return;
      }

      const { port } = address;
      probe.close((error) => (error ? reject(error) : resolve(port)));
    });
  });
}

async function waitForHealth(baseUrl: string, process: ChildProcess) {
  const startedAt = Date.now();

  while (Date.now() - startedAt < STARTUP_TIMEOUT_MS) {
    if (process.exitCode !== null) {
      throw new Error(`MentorFit API exited before becoming healthy (exit ${process.exitCode}).`);
    }

    try {
      const response = await fetch(`${baseUrl}/api/health`);
      if (response.ok) {
        return;
      }
    } catch {
      // The server is still starting.
    }

    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }

  throw new Error(`MentorFit API did not become healthy within ${STARTUP_TIMEOUT_MS / 1_000} seconds.`);
}

async function stopProcess(process: ChildProcess) {
  if (process.exitCode !== null || !process.pid) {
    return;
  }

  process.kill('SIGTERM');

  await Promise.race([
    new Promise<void>((resolve) => process.once('exit', () => resolve())),
    new Promise<void>((resolve) => setTimeout(resolve, 3_000)),
  ]);

  if (process.exitCode === null) {
    process.kill('SIGKILL');
  }
}

async function run() {
  const port = Number(process.env.TEST_APP_PORT) || await findAvailablePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const testDataRoot = await mkdtemp(path.join(tmpdir(), 'mentorfit-api-test-'));
  // Never exercise a configured payment provider or OAuth account in the fixture suite.
  const testEnv = {
    ...process.env,
    APP_ENV: 'test',
    COOKIE_SECURE: process.env.TEST_EXPECT_SECURE_COOKIE === 'true' ? 'true' : 'false',
    GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '', GOOGLE_CALLBACK_URL: '',
    STRIPE_SECRET_KEY: '', STRIPE_WEBHOOK_SECRET: '', STRIPE_PRICE_ID: '',
  };
  const serverProcess = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
    cwd: process.cwd(),
    env: {
      ...testEnv,
      PORT: String(port),
      APP_URL: baseUrl,
      PUBLIC_APP_URL: baseUrl,
      PRECOMPUTE_ON_STARTUP: 'false',
      DISABLE_HMR: 'true',
      MENTORFIT_DATA_ROOT: testDataRoot,
      MENTORFIT_API_ONLY: 'true',
      MENTORFIT_API_TEST_MODE: 'true',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  serverProcess.stdout?.pipe(process.stdout);
  serverProcess.stderr?.pipe(process.stderr);

  const stopOnSignal = () => {
    void stopProcess(serverProcess).finally(() => process.exit(130));
  };

  process.once('SIGINT', stopOnSignal);
  process.once('SIGTERM', stopOnSignal);

  try {
    await waitForHealth(baseUrl, serverProcess);

    const testProcess = spawn(process.execPath, ['--import', 'tsx', 'server/test-runner.ts'], {
      cwd: process.cwd(),
      env: {
        ...testEnv,
        TEST_APP_URL: baseUrl,
      },
      stdio: 'inherit',
    });

    const exitCode = await new Promise<number>((resolve, reject) => {
      testProcess.once('error', reject);
      testProcess.once('exit', (code) => resolve(code ?? 1));
    });

    if (exitCode !== 0) {
      process.exitCode = exitCode;
    }
  } finally {
    process.removeListener('SIGINT', stopOnSignal);
    process.removeListener('SIGTERM', stopOnSignal);
    await stopProcess(serverProcess);
    await rm(testDataRoot, { recursive: true, force: true });
  }
}

run().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
