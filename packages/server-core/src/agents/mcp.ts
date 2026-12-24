import { isObject, type Json } from './json';

export const MCP_SERVER_NAME = 'vibetree';

export interface McpTool {
  description: string;
  inputSchema: { type: 'object'; properties: Record<string, Json>; required: string[] };
  /** Resolves with what the agent is told. Throw to report a mistake in the input */
  call(input: Json): Promise<string>;
}

const METHOD_NOT_FOUND = -32601;

/** Answers one MCP message. Returns null for notifications, which get no reply */
export async function handleMcpMessage(
  message: unknown,
  tools: Record<string, McpTool>,
  instructions: string
): Promise<object | null> {
  if (!isObject(message) || message.id === undefined) return null;
  const params = isObject(message.params) ? message.params : {};
  const reply = (body: object) => ({ jsonrpc: '2.0', id: message.id, ...body });

  switch (message.method) {
    case 'initialize':
      return reply({
        result: {
          protocolVersion: params.protocolVersion,
          capabilities: { tools: {} },
          serverInfo: { name: MCP_SERVER_NAME, version: '1' },
          instructions
        }
      });
    case 'ping':
      return reply({ result: {} });
    case 'tools/list':
      return reply({
        result: {
          tools: Object.entries(tools).map(([name, { description, inputSchema }]) => ({
            name,
            description,
            inputSchema
          }))
        }
      });
    case 'tools/call': {
      const name = String(params.name);
      if (!Object.hasOwn(tools, name)) {
        return reply({ error: { code: METHOD_NOT_FOUND, message: `Unknown tool: ${name}` } });
      }
      const input = isObject(params.arguments) ? params.arguments : {};
      const result = await tools[name].call(input).then(
        (text) => ({ text, isError: false }),
        (error: Error) => ({ text: error.message, isError: true })
      );
      return reply({
        result: { content: [{ type: 'text', text: result.text }], isError: result.isError }
      });
    }
    default:
      return reply({ error: { code: METHOD_NOT_FOUND, message: 'Method not found' } });
  }
}
