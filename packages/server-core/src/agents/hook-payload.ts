import fs from 'fs';
import path from 'path';
import type { AgentAnswer, AgentQuestion, ProposedEdit } from '@vibetree/core';
import type { AgentEvent, ToolCall } from './events';
import { isObject, text } from './json';
import { parseStepCall } from './steps';

type PermissionDecision =
  | Exclude<AgentAnswer, { behavior: 'allow' }>
  | { behavior: 'allow'; updatedInput?: Record<string, unknown> };

const QUESTION_TOOL = 'AskUserQuestion';
const PLAN_TOOL = 'ExitPlanMode';
/** Input fields that say what a tool call does, most telling first */
const SUMMARY_FIELDS = ['command', 'plan', 'file_path', 'url', 'query'];
/** Requests are sent again with every update, so a longer edit is left to the terminal */
const MAX_EDIT_LENGTH = 50_000;

export function summarize(input: unknown): string {
  if (!isObject(input)) return '';
  for (const field of SUMMARY_FIELDS) {
    const value = text(input[field]);
    if (value) return value;
  }
  return JSON.stringify(input);
}

/** Files in the agent's folder read better without the folder. Others keep their full path */
function shortenPath(file: string, cwd: string): string {
  const relative = path.relative(cwd, file);
  return relative.startsWith('..') || path.isAbsolute(relative) ? file : relative;
}

function parseEdit(tool: string, input: unknown): ProposedEdit | undefined {
  if (!isObject(input)) return undefined;
  const [before, after] =
    tool === 'Edit'
      ? [input.old_string, input.new_string]
      : tool === 'Write'
        ? ['', input.content]
        : [];
  if (typeof before !== 'string' || typeof after !== 'string') return undefined;
  if (before.length + after.length > MAX_EDIT_LENGTH) return undefined;
  const file = text(input.file_path);
  const overwrites = tool === 'Write' && file !== undefined && fs.existsSync(file);
  return {
    before,
    after,
    ...(input.replace_all === true && { everywhere: true }),
    ...(overwrites && { overwrites })
  };
}

function parseApproval({ tool, input }: ToolCall, cwd: string) {
  const file = isObject(input) ? text(input.file_path) : undefined;
  const edit = parseEdit(tool, input);
  const isPlan = tool === PLAN_TOOL && isObject(input) && text(input.plan) !== undefined;
  return {
    kind: 'approval' as const,
    tool,
    summary: edit && file ? shortenPath(file, cwd) : summarize(input),
    ...(isPlan && { isPlan }),
    ...(edit && { edit })
  };
}

export function parseQuestions(input: unknown): AgentQuestion[] {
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

/** Reads the payload Claude Code and Codex pass to their hooks */
export function parseHook(payload: unknown): AgentEvent | null {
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
            : parseApproval(call, cwd)
      };
    case 'PostToolUse': {
      const steps = parseStepCall(call.tool, call.input, payload.tool_response);
      return { ...base, type: 'tool-finished', call, ...(steps && { steps }) };
    }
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

const DENIED = 'The user looked at this and said no. Ask them what to do instead.';

/** The reply that settles a PermissionRequest hook. Without a message, agents blame the hook */
export function permissionDecision(decision: PermissionDecision): unknown {
  return {
    hookSpecificOutput: {
      hookEventName: 'PermissionRequest',
      decision:
        decision.behavior === 'deny'
          ? { ...decision, message: decision.message || DENIED }
          : decision
    }
  };
}
