import fs from 'fs';
import readline from 'readline';
import type { AgentAnswer, AgentQuestion, TokenUsage } from '@vibetree/core';
import type { AgentAdapter, AgentEvent, ToolCall } from './events';

type Json = Record<string, unknown>;

const QUESTION_TOOL = 'AskUserQuestion';
/** Input fields that say what a tool call does, most telling first */
const SUMMARY_FIELDS = ['command', 'plan', 'file_path', 'url', 'query'];

function isObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value ? value : undefined;
}

function summarize(input: unknown): string {
  if (!isObject(input)) return '';
  for (const field of SUMMARY_FIELDS) {
    const value = text(input[field]);
    if (value) return value;
  }
  return JSON.stringify(input);
}

function parseQuestions(input: unknown): AgentQuestion[] {
  if (!isObject(input) || !Array.isArray(input.questions)) return [];
  return input.questions.filter(isObject).map((question) => ({
    question: text(question.question) ?? '',
    header: text(question.header),
    multiSelect: question.multiSelect === true,
    options: (Array.isArray(question.options) ? question.options : [])
      .filter(isObject)
      .map((option) => ({
        label: text(option.label) ?? '',
        description: text(option.description)
      }))
  }));
}

function parse(payload: unknown): AgentEvent | null {
  if (!isObject(payload)) return null;
  const sessionId = text(payload.session_id);
  const cwd = text(payload.cwd);
  if (!sessionId || !cwd) return null;

  const base = { sessionId, cwd, transcriptPath: text(payload.transcript_path) };
  const call: ToolCall = { tool: text(payload.tool_name) ?? '', input: payload.tool_input };

  switch (payload.hook_event_name) {
    case 'SessionStart':
      return { ...base, type: 'started' };
    case 'UserPromptSubmit':
      return { ...base, type: 'working', prompt: text(payload.prompt) ?? '' };
    case 'PermissionRequest':
      return {
        ...base,
        type: 'request',
        call,
        request:
          call.tool === QUESTION_TOOL
            ? { kind: 'question', questions: parseQuestions(call.input) }
            : { kind: 'approval', tool: call.tool, summary: summarize(call.input) }
      };
    case 'PostToolUse':
    case 'PostToolUseFailure':
      return { ...base, type: 'tool-finished', call };
    case 'Stop':
      return { ...base, type: 'finished', message: text(payload.last_assistant_message) };
    case 'StopFailure':
      return { ...base, type: 'failed', message: text(payload.last_assistant_message) };
    case 'Interrupt':
      return { ...base, type: 'interrupted' };
    case 'SessionEnd':
      return { ...base, type: 'ended' };
    default:
      return null;
  }
}

function formatAnswer(answer: AgentAnswer, call: ToolCall): unknown {
  const decision =
    answer.behavior === 'answer'
      ? {
          behavior: 'allow',
          updatedInput: { ...(isObject(call.input) ? call.input : {}), answers: answer.answers }
        }
      : answer;
  return { hookSpecificOutput: { hookEventName: 'PermissionRequest', decision } };
}

function count(value: unknown): number {
  return typeof value === 'number' ? value : 0;
}

/**
 * Sums usage over a transcript. Claude Code writes one line per content
 * block, repeating the message's usage, so only the last line of each
 * message counts.
 */
async function readUsage(transcriptPath: string): Promise<TokenUsage | undefined> {
  const byMessage = new Map<string, TokenUsage>();
  const lines = readline.createInterface({ input: fs.createReadStream(transcriptPath) });
  try {
    for await (const line of lines) {
      if (!line.includes('"usage"')) continue;
      let entry: unknown;
      try {
        entry = JSON.parse(line);
      } catch {
        // The last line can be half written
        continue;
      }
      const message = isObject(entry) && isObject(entry.message) ? entry.message : undefined;
      const id = text(message?.id);
      if (!id || !isObject(message?.usage)) continue;
      const usage = message.usage;
      byMessage.set(id, {
        input: count(usage.input_tokens),
        output: count(usage.output_tokens),
        cacheRead: count(usage.cache_read_input_tokens),
        cacheWrite: count(usage.cache_creation_input_tokens)
      });
    }
  } catch {
    return undefined;
  }
  if (byMessage.size === 0) return undefined;

  const total: TokenUsage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  for (const usage of byMessage.values()) {
    total.input += usage.input;
    total.output += usage.output;
    total.cacheRead += usage.cacheRead;
    total.cacheWrite += usage.cacheWrite;
  }
  return total;
}

export const claudeAdapter: AgentAdapter = { parse, formatAnswer, readUsage };
