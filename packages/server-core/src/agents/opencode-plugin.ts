import { MCP_SERVER_NAME } from './mcp';
import { reportFunction } from './plugin-source';
import { mcpScript } from './reporter';

/** A plugin for OpenCode's global plugin folder */
export function openCodePlugin(homeDir: string): string {
  return `${reportFunction(homeDir, 'opencode')}
const add = (total, { tokens }) => ({
  input: total.input + tokens.input,
  output: total.output + tokens.output + tokens.reasoning,
  cacheRead: total.cacheRead + tokens.cache.read,
  cacheWrite: total.cacheWrite + tokens.cache.write
})

export const VibeTree = async ({ client }) => {
  const sessions = new Map()
  const asking = new Map()

  async function load(id) {
    if (!sessions.has(id)) {
      const { data } = await client.session.get({ path: { id } })
      if (data) sessions.set(id, data)
    }
    return sessions.get(id)
  }

  // Subagents run in child sessions, but ask in the session the user sees
  async function identify(id) {
    const session = await load(id)
    if (!session) return null
    if (session.parentID) return identify(session.parentID)
    return { sessionId: session.id, cwd: session.directory }
  }

  async function ask({ id, sessionID }, event, reply) {
    const session = await identify(sessionID)
    if (!session) return
    const settled = new AbortController()
    asking.set(id, settled)
    const answer = await report({ ...session, ...event }, settled.signal)
    asking.delete(id)
    if (answer) await reply(answer)
  }

  const call = (url, body) =>
    client._client.post({ url, body, headers: { 'content-type': 'application/json' } })

  async function finish(id) {
    const session = await identify(id)
    if (session?.sessionId !== id) return
    const { data = [] } = await client.session.messages({ path: { id } })
    const replies = data.filter(({ info }) => info.role === 'assistant')
    const last = replies.at(-1)
    const error = last?.info.error
    const usage = replies.reduce(
      (total, { info }) => add(total, info),
      { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }
    )
    await report({
      ...session,
      usage,
      type: !error ? 'finished' : error.name === 'MessageAbortedError' ? 'interrupted' : 'failed',
      message: error?.data?.message ?? last?.parts.findLast(({ type }) => type === 'text')?.text
    })
  }

  const handlers = {
    'session.idle': ({ sessionID }) => finish(sessionID),
    'session.deleted': ({ info }) =>
      info.parentID ? null : report({ type: 'ended', sessionId: info.id, cwd: info.directory }),
    'todo.updated': async ({ sessionID, todos }) => {
      const session = await identify(sessionID)
      if (session?.sessionId === sessionID) await report({ ...session, type: 'steps', steps: todos })
    },
    'permission.asked': (asked) =>
      ask(
        asked,
        {
          type: 'approval',
          tool: asked.permission,
          input: { command: asked.metadata?.command ?? asked.patterns.join(', ') }
        },
        (answer) =>
          call('/permission/' + asked.id + '/reply', {
            reply: answer.behavior === 'allow' ? 'once' : 'reject',
            message: answer.message
          })
      ),
    'question.asked': (asked) =>
      ask(
        asked,
        {
          type: 'question',
          questions: asked.questions.map((question) => ({
            ...question,
            multiSelect: question.multiple === true
          }))
        },
        (answer) =>
          answer.behavior === 'answer'
            ? call('/question/' + asked.id + '/reply', {
                answers: asked.questions.map(({ question, multiple }) =>
                  multiple ? answer.answers[question].split(', ') : [answer.answers[question]]
                )
              })
            : call('/question/' + asked.id + '/reject')
      ),
    'permission.replied': ({ requestID }) => asking.get(requestID)?.abort(),
    'question.replied': ({ requestID }) => asking.get(requestID)?.abort(),
    'question.rejected': ({ requestID }) => asking.get(requestID)?.abort()
  }

  return {
    config: async (config) => {
      const command = ['sh', ${JSON.stringify(mcpScript(homeDir))}, 'opencode']
      config.mcp = { ...config.mcp, ${MCP_SERVER_NAME}: { type: 'local', command } }
      const { permission } = config
      const rules = typeof permission === 'string' ? { '*': permission } : permission
      config.permission = { ...rules, '${MCP_SERVER_NAME}_*': 'allow' }
    },
    event: async ({ event }) => {
      await handlers[event.type]?.(event.properties)
    },
    'chat.message': async ({ sessionID }, { parts }) => {
      const session = await identify(sessionID)
      if (session?.sessionId !== sessionID) return
      const prompt = parts.filter(({ type, synthetic }) => type === 'text' && !synthetic)
      await report({ ...session, type: 'working', prompt: prompt.map(({ text }) => text).join('\\n') })
    },
    dispose: async () => {
      const open = [...sessions.values()].filter(({ parentID }) => !parentID)
      await Promise.all(
        open.map(({ id, directory }) => report({ type: 'ended', sessionId: id, cwd: directory }))
      )
    }
  }
}
`;
}
