import fs from 'fs/promises';
import path from 'path';

/**
 * The hook command every agent runs. Terminals opened by VibeTree pass the
 * server address in the environment; agents started elsewhere read it from
 * the endpoint file. With no server to reach it exits quietly, so agents work
 * normally while VibeTree is closed.
 */
const REPORT_SCRIPT = `#!/bin/sh
if [ -z "$VIBETREE_REPORT_URL" ]; then
  endpoint="$(dirname "$0")/endpoint"
  [ -r "$endpoint" ] || exit 0
  { read -r VIBETREE_REPORT_URL; read -r VIBETREE_REPORT_TOKEN; } < "$endpoint"
fi
curl -sf --noproxy '*' --connect-timeout 1 -X POST \\
  -H "Authorization: Bearer $VIBETREE_REPORT_TOKEN" \\
  -H "Content-Type: application/json" \\
  --data-binary @- "$VIBETREE_REPORT_URL/$1"
exit 0
`;

export function reporterDir(homeDir: string): string {
  return path.join(homeDir, '.vibetree', 'agent-hooks');
}

export function reporterScript(homeDir: string): string {
  return path.join(reporterDir(homeDir), 'report.sh');
}

export async function installReporter(homeDir: string): Promise<void> {
  await fs.mkdir(reporterDir(homeDir), { recursive: true });
  await fs.writeFile(reporterScript(homeDir), REPORT_SCRIPT, { mode: 0o755 });
}

export function endpointFile(homeDir: string): string {
  return path.join(reporterDir(homeDir), 'endpoint');
}

function endpointContent(url: string, token: string): string {
  return `${url}\n${token}\n`;
}

export async function publishEndpoint(homeDir: string, url: string, token: string): Promise<void> {
  await fs.mkdir(reporterDir(homeDir), { recursive: true });
  const file = endpointFile(homeDir);
  // Replaced, not rewritten: mode applies only when the file is created
  await fs.rm(file, { force: true });
  await fs.writeFile(file, endpointContent(url, token), { mode: 0o600 });
}

/** Leaves the file alone when another VibeTree has replaced it since */
export async function withdrawEndpoint(homeDir: string, url: string, token: string): Promise<void> {
  const file = endpointFile(homeDir);
  const current = await fs.readFile(file, 'utf8').catch(() => null);
  if (current === endpointContent(url, token)) await fs.rm(file, { force: true });
}
