import { execFile } from 'child_process';
import fs from 'fs/promises';
import path from 'path';
import type { AgentKind } from '@vibetree/core';

const CHECK_TIMEOUT_MS = 5000;

/**
 * Finds the server for the scripts below. Terminals opened by VibeTree pass
 * its address in the environment; agents started elsewhere read it from the
 * endpoint file.
 */
const LOCATE = `locate() {
  [ -n "$VIBETREE_REPORT_URL" ] && url=$VIBETREE_REPORT_URL token=$VIBETREE_REPORT_TOKEN && return
  endpoint="$(dirname "$0")/endpoint"
  [ -r "$endpoint" ] && { read -r url; read -r token; } < "$endpoint"
}
post() {
  report=$1
  shift
  curl -sf --noproxy '*' --connect-timeout 1 "$@" -X POST \\
    -H "Authorization: Bearer $token" \\
    -H "Content-Type: application/json" \\
    -H "X-VibeTree-Cwd: $PWD" \\
    --data-binary @- "$url/$report"
}
`;

/**
 * The hook command every agent runs. With no server to reach it exits
 * quietly, so agents work normally while VibeTree is closed. It always reads
 * the whole payload, because exiting early breaks the agent's write.
 */
const REPORT_SCRIPT = `#!/bin/sh
${LOCATE}
locate && post "$1"
cat > /dev/null
exit 0
`;

/**
 * A stdio MCP server that passes each message on to VibeTree. While VibeTree
 * is closed or stuck it answers by itself and offers no tools, so agents start
 * soon and do not show a failed server. The sed that ships with macOS knows
 * alternation only with -E.
 */
const MCP_SCRIPT = `#!/bin/sh
${LOCATE}
while IFS= read -r message; do
  if locate && reply="$(printf '%s' "$message" | post "mcp/$1" --max-time 3)"; then
    [ -n "$reply" ] && printf '%s\\n' "$reply"
    continue
  fi
  id="$(printf '%s' "$message" | sed -nE 's/.*"id":("[^"]*"|[0-9]+).*/\\1/p')"
  [ -n "$id" ] || continue
  case "$message" in
    *'"method":"initialize"'*)
      version="$(printf '%s' "$message" | sed 's/.*"protocolVersion":"\\([^"]*\\)".*/\\1/')"
      printf '{"jsonrpc":"2.0","id":%s,"result":{"protocolVersion":"%s","capabilities":{},"serverInfo":{"name":"vibetree","version":"0"}}}\\n' "$id" "$version" ;;
    *)
      printf '{"jsonrpc":"2.0","id":%s,"error":{"code":-32000,"message":"VibeTree is not running"}}\\n' "$id" ;;
  esac
done
`;

export function reporterDir(homeDir: string): string {
  return path.join(homeDir, '.vibetree', 'agent-hooks');
}

export function reporterScript(homeDir: string): string {
  return path.join(reporterDir(homeDir), 'report.sh');
}

export function mcpScript(homeDir: string): string {
  return path.join(reporterDir(homeDir), 'mcp.sh');
}

export async function installScripts(homeDir: string): Promise<void> {
  await fs.mkdir(reporterDir(homeDir), { recursive: true });
  await fs.writeFile(reporterScript(homeDir), REPORT_SCRIPT, { mode: 0o755 });
  await fs.writeFile(mcpScript(homeDir), MCP_SCRIPT, { mode: 0o755 });
}

/** Asks the installed MCP server for its tools, as an agent does, and throws if it offers none */
export function checkScripts(homeDir: string, agent: AgentKind): Promise<void> {
  // The endpoint file is what counts, not the address of a VibeTree this one was started from
  const { VIBETREE_REPORT_URL: _url, VIBETREE_REPORT_TOKEN: _token, ...env } = process.env;
  return new Promise((resolve, reject) => {
    const child = execFile(
      'sh',
      [mcpScript(homeDir), agent],
      { timeout: CHECK_TIMEOUT_MS, env },
      (error, stdout, stderr) => {
        if (stdout.includes('"capabilities":{"tools"')) return resolve();
        const reason = stderr.trim() || error?.message || 'it did not reach VibeTree';
        reject(new Error(`The script agents report through does not work: ${reason}`));
      }
    );
    child.stdin?.on('error', () => {});
    const params = { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: {} };
    child.stdin?.end(
      `${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params })}\n`
    );
  });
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
