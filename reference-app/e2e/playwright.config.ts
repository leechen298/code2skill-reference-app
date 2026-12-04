import { defineConfig, devices } from '@playwright/test';
import path from 'node:path';

export const ROOT = path.resolve(__dirname, '..');

function requireLoopbackUrl(name: string): string {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') {
    throw new Error(`${name} is required. Run E2E through \`npm test\`, not Playwright directly.`);
  }
  const url = new URL(raw);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '::1'].includes(url.hostname)) {
    throw new Error(`${name} must be an HTTP loopback URL; received ${url.origin}.`);
  }
  return url.origin;
}

export const API_BASE_URL = requireLoopbackUrl('C2S_E2E_API_BASE_URL');
export const WEB_BASE_URL = requireLoopbackUrl('C2S_E2E_WEB_BASE_URL');
const E2E_DB_PATH = process.env.C2S_E2E_DB_PATH;
if (E2E_DB_PATH === undefined || E2E_DB_PATH.trim() === '') {
  throw new Error('C2S_E2E_DB_PATH is required. Run E2E through `npm test`.');
}
const DATABASE_URL = `sqlite:///${path.resolve(E2E_DB_PATH)}`;
const BACKEND_PYTHON = path.join(ROOT, 'backend', '.venv', 'bin', 'python');

export default defineConfig({
  testDir: './tests',
  testMatch: /.*\.spec\.ts$/,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  timeout: 90000,
  expect: { timeout: 10000 },
  use: {
    baseURL: WEB_BASE_URL,
    trace: 'on-first-retry',
    actionTimeout: 10000,
    navigationTimeout: 20000,
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    viewport: { width: 1280, height: 720 },
  },
  webServer: [
    {
      command: `"${BACKEND_PYTHON}" -m uvicorn app.main:app --host 127.0.0.1 --port ${new URL(API_BASE_URL).port}`,
      cwd: path.join(ROOT, 'backend'),
      url: `${API_BASE_URL}/health`,
      env: {
        ...process.env,
        APP_ENV: 'test',
        DATABASE_URL,
        CORS_ORIGINS: WEB_BASE_URL,
      },
      reuseExistingServer: false,
      stdout: 'pipe',
      stderr: 'pipe',
      timeout: 60_000,
    },
    {
      command: `npm run dev -- --host 127.0.0.1 --port ${new URL(WEB_BASE_URL).port} --strictPort`,
      cwd: path.join(ROOT, 'frontend'),
      url: `${WEB_BASE_URL}/employees`,
      env: {
        ...process.env,
        VITE_API_BASE_URL: API_BASE_URL,
      },
      reuseExistingServer: false,
      stdout: 'pipe',
      stderr: 'pipe',
      timeout: 60_000,
    },
  ],
  outputDir: path.join(ROOT, 'e2e/test-results'),
  reporter: [
    ['list'],
    ['html', { outputFolder: path.join(ROOT, 'e2e/playwright-report'), open: 'never' }],
  ],
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
