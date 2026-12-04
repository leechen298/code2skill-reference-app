import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const E2E_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LOOPBACK = '127.0.0.1';

function allocatePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.unref();
    server.once('error', reject);
    server.listen(0, LOOPBACK, () => {
      const address = server.address();
      if (address === null || typeof address === 'string') {
        server.close();
        reject(new Error('Could not allocate a loopback port.'));
        return;
      }
      const port = address.port;
      server.close((error) => (error ? reject(error) : resolve(port)));
    });
  });
}

const runtimeDir = mkdtempSync(path.join(tmpdir(), 'c2s-reference-e2e-'));
const databasePath = path.join(runtimeDir, 'e2e.sqlite3');
const [apiPort, webPort] = await Promise.all([allocatePort(), allocatePort()]);
const apiBaseUrl = `http://${LOOPBACK}:${apiPort}`;
const webBaseUrl = `http://${LOOPBACK}:${webPort}`;

const require = createRequire(import.meta.url);
const playwrightPackage = require.resolve('@playwright/test/package.json');
const playwrightCli = path.join(path.dirname(playwrightPackage), 'cli.js');
const runtimeEnv = {
  ...process.env,
  APP_ENV: 'test',
  DATABASE_URL: `sqlite:///${databasePath}`,
  CORS_ORIGINS: webBaseUrl,
  VITE_API_BASE_URL: apiBaseUrl,
  C2S_E2E_API_BASE_URL: apiBaseUrl,
  C2S_E2E_WEB_BASE_URL: webBaseUrl,
  C2S_E2E_DB_PATH: databasePath,
};

const playwright = spawn(process.execPath, [playwrightCli, 'test', ...process.argv.slice(2)], {
  cwd: E2E_ROOT,
  env: runtimeEnv,
  stdio: 'inherit',
});

let forwardedSignal = null;
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    forwardedSignal = signal;
    playwright.kill(signal);
  });
}

let exitCode = 1;
try {
  exitCode = await new Promise((resolve, reject) => {
    playwright.once('error', reject);
    playwright.once('exit', (code, signal) => {
      if (signal !== null && forwardedSignal === null) {
        reject(new Error(`Playwright terminated unexpectedly by ${signal}.`));
      } else if (forwardedSignal !== null) {
        resolve(128 + (forwardedSignal === 'SIGINT' ? 2 : 15));
      } else {
        resolve(code ?? 1);
      }
    });
  });
} finally {
  // Playwright owns both webServer children and waits for their termination before exiting.
  // Only after that lifecycle is complete may the isolated database be removed.
  rmSync(runtimeDir, { recursive: true, force: true });
}

process.exitCode = exitCode;
