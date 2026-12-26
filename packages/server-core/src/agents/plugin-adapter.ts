import type { AgentQuestion, TokenUsage } from '@vibetree/core';
import type { AgentAdapter, AgentEvent } from './events';
import { parseQuestions, summarize } from './hook-payload';
import { count, isObject, text } from './json';
import { parseStepList } from './steps';

function parseUsage(value: unknown): TokenUsage | undefined {
  if (!isObject(value)) return undefined;
  return {
    input: count(value.input),
    output: count(value.output),
    cacheRead: count(value.cacheRead),
    cacheWrite: count(value.cacheWrite)
  };
}

function parse(payload: unknown): AgentEvent | null {
  if (!isObject(payload)) return null;
  const sessionId = text(payload.sessionId);
  const cwd = text(payload.cwd);
  if (!sessionId || !cwd) return null;

  const base = { sessionId, cwd, usage: parseUsage(payload.usage) };
  const message = text(payload.message);

  switch (payload.type) {
    case 'started':
    case 'resumed':
    case 'interrupted':
    case 'ended':
      return { ...base, type: payload.type };
    case 'waiting':
    case 'finished':
    case 'failed':
      return { ...base, type: payload.type, message };
    case 'working':
      return { ...base, type: 'working', prompt: text(payload.prompt) ?? '' };
    case 'steps':
      return { ...base, type: 'resumed', steps: parseStepList(payload.steps, 'content') };
    case 'approval': {
      const tool = text(payload.tool) ?? '';
      return {
        ...base,
        type: 'request',
        call: { tool, input: payload.input },
        request: { kind: 'approval', tool, summary: summarize(payload.input) }
      };
    }
    case 'question': {
      const questions: AgentQuestion[] = parseQuestions(payload);
      return {
        ...base,
        type: 'request',
        call: { tool: 'question', input: questions },
        request: { kind: 'question', questions }
      };
    }
    default:
      return null;
  }
}

/** For agents that run a VibeTree plugin, which already reports in VibeTree's terms */
export const pluginAdapter: AgentAdapter = { parse, formatAnswer: (answer) => answer };
