import type { AgentAnswer, TokenUsage } from '@vibetree/core';
import type { AgentAdapter, ToolCall } from './events';
import { parseHook, permissionDecision } from './hook-payload';
import { count, isObject, readJsonLines, text } from './json';

function formatAnswer(answer: AgentAnswer, call: ToolCall): unknown {
  if (answer.behavior !== 'answer') return permissionDecision(answer);
  const input = isObject(call.input) ? call.input : {};
  return permissionDecision({
    behavior: 'allow',
    updatedInput: { ...input, answers: answer.answers }
  });
}

/**
 * Sums usage over a transcript. Claude Code writes one line per content
 * block, repeating the message's usage, so only the last line of each
 * message counts.
 */
async function readUsage(transcriptPath: string): Promise<TokenUsage | undefined> {
  const byMessage = new Map<string, TokenUsage>();
  for await (const { message } of readJsonLines(transcriptPath, '"usage"')) {
    if (!isObject(message) || !isObject(message.usage)) continue;
    const id = text(message.id);
    if (!id) continue;
    byMessage.set(id, {
      input: count(message.usage.input_tokens),
      output: count(message.usage.output_tokens),
      cacheRead: count(message.usage.cache_read_input_tokens),
      cacheWrite: count(message.usage.cache_creation_input_tokens)
    });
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

export const claudeAdapter: AgentAdapter = { parse: parseHook, formatAnswer, readUsage };
