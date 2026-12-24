/**
 * Boots the packaged app from release/ and waits for its embedded server to
 * listen. Unit and e2e tests run against the workspace node_modules, so this
 * is the only check that notices a dependency missing from app.asar.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const READY = /\[EmbeddedServer\] Listening on/;
const FAILED = /Uncaught Exception|Cannot find module/;

// The Intel Mac app can be started on Apple Silicon through Rosetta
const arch = process.argv[2] ?? process.arch;
// Rosetta translates all of Electron before the first launch
const TIMEOUT_MS = arch === process.arch ? 60_000 : 300_000;
const releaseDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'release');

const CANDIDATES = {
  linux: ['linux-unpacked/vibetree-desktop'],
  win32: ['win-unpacked/VibeTree.exe'],
  darwin: [`${arch === 'x64' ? 'mac' : `mac-${arch}`}/VibeTree.app/Contents/MacOS/VibeTree`]
};

const executable = (CANDIDATES[process.platform] ?? [])
  .map((candidate) => path.join(releaseDir, candidate))
  .find(existsSync);

if (!executable) {
  console.error(`No packaged app for ${process.platform}/${arch} in ${releaseDir}`);
  process.exit(1);
}

const userData = mkdtempSync(path.join(tmpdir(), 'vibetree-smoke-'));
const args = [`--user-data-dir=${userData}`];
if (process.platform === 'linux') args.push('--no-sandbox');

console.log(`Starting ${executable}`);
const app = spawn(executable, args, { stdio: ['ignore', 'pipe', 'pipe'] });

let output = '';
let settled = false;

function finish(error) {
  if (settled) return;
  settled = true;
  clearTimeout(timer);
  app.kill('SIGKILL');
  try {
    rmSync(userData, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  } catch {
    // Windows can hold profile files briefly after the process is gone
  }
  if (error) {
    console.error(`${output}\nPackaged app failed to start: ${error}`);
    process.exit(1);
  }
  console.log(`Packaged app started after ${Math.round(performance.now() / 1000)}s`);
  process.exit(0);
}

const timer = setTimeout(() => finish(`not ready after ${TIMEOUT_MS / 1000}s`), TIMEOUT_MS);

function onData(chunk) {
  output += chunk;
  if (READY.test(output)) finish();
  else if (FAILED.test(output)) setTimeout(() => finish('uncaught exception'), 500);
}

app.stdout.on('data', onData);
app.stderr.on('data', onData);
app.on('error', (error) => finish(error.message));
app.on('exit', (code, signal) => finish(`exited early (${signal ?? code})`));
