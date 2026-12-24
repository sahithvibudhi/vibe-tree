import { MCP_SERVER_NAME } from './mcp';
import { reportFunction } from './plugin-source';
import { mcpScript } from './reporter';

/** An extension for Pi's global extensions folder */
export function piExtension(homeDir: string): string {
  return `${reportFunction(homeDir, 'pi')}
const send = (ctx, type, details) =>
  report({ type, sessionId: ctx.sessionManager.getSessionId(), cwd: ctx.cwd, ...details })

const replies = (ctx) =>
  ctx.sessionManager
    .getEntries()
    .filter(({ type, message }) => type === 'message' && message.role === 'assistant')
    .map(({ message }) => message)

const sumUsage = (messages) => {
  const total = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }
  for (const { usage } of messages) {
    for (const key of Object.keys(total)) total[key] += usage?.[key] ?? 0
  }
  return total
}

const textOf = (message) =>
  message?.content
    .filter(({ type }) => type === 'text')
    .map(({ text }) => text)
    .join('\\n')

export default function (pi) {
  let waiting = false

  const args = [${JSON.stringify(mcpScript(homeDir))}, 'pi']
  pi.registerMcpServer?.('${MCP_SERVER_NAME}', { command: 'sh', args, exposure: 'direct' })

  pi.on('session_start', (_event, ctx) => send(ctx, 'started'))
  pi.on('before_agent_start', async (event, ctx) => {
    await send(ctx, 'working', { prompt: event.prompt })
  })
  pi.on('ui_prompt_start', async (event, ctx) => {
    waiting = !ctx.isIdle()
    if (waiting) await send(ctx, 'waiting', { message: event.title })
  })
  pi.on('ui_prompt_end', async (_event, ctx) => {
    if (waiting) await send(ctx, 'resumed')
    waiting = false
  })
  pi.on('agent_settled', async (event, ctx) => {
    const messages = replies(ctx)
    const last = messages.at(-1)
    const failed = last?.stopReason === 'error'
    await send(ctx, event.aborted ? 'interrupted' : failed ? 'failed' : 'finished', {
      message: failed ? last.errorMessage : textOf(last),
      usage: sumUsage(messages)
    })
  })
  pi.on('session_shutdown', (_event, ctx) => send(ctx, 'ended'))
}
`;
}
