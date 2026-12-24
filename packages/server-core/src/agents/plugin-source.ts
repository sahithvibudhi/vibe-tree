import type { AgentKind } from '@vibetree/core';
import { endpointFile } from './reporter';

/**
 * Defines `report(event, signal)` for plugins that run inside an agent. It
 * finds the server the way report.sh does, resolves with VibeTree's answer if
 * there is one, and never throws.
 */
export function reportFunction(homeDir: string, agent: AgentKind): string {
  return `import { readFileSync } from 'node:fs'
import { request } from 'node:http'

const ENDPOINT_FILE = ${JSON.stringify(endpointFile(homeDir))}

function endpoint() {
  const { VIBETREE_REPORT_URL, VIBETREE_REPORT_TOKEN } = process.env
  if (VIBETREE_REPORT_URL) return [VIBETREE_REPORT_URL, VIBETREE_REPORT_TOKEN]
  return readFileSync(ENDPOINT_FILE, 'utf8').split('\\n')
}

function post(url, token, body, signal) {
  return new Promise((resolve, reject) => {
    // Not fetch, which would send a local address through the user's proxy
    const headers = { authorization: 'Bearer ' + token, 'content-type': 'application/json' }
    const outgoing = request(url, { method: 'POST', headers, signal, agent: false }, async (response) => {
      try {
        let text = ''
        for await (const chunk of response.setEncoding('utf8')) text += chunk
        resolve(response.statusCode === 200 ? JSON.parse(text) : undefined)
      } catch (error) {
        reject(error)
      }
    })
    outgoing.on('error', reject)
    outgoing.end(body)
  })
}

async function report(event, signal = AbortSignal.timeout(2000)) {
  try {
    const [url, token] = endpoint()
    return await post(url + '/${agent}', token, JSON.stringify(event), signal)
  } catch {
    // VibeTree is closed, or the request was settled in the terminal
  }
}
`;
}
