import type { TokenUsage } from '@vibetree/core';
import type { AgentAdapter } from './events';
import { parseHook, permissionDecision } from './hook-payload';
import { count, isObject, readJsonLines } from './json';

/** Codex keeps a running total in its session file, with cached tokens counted as input */
async function readUsage(transcriptPath: string): Promise<TokenUsage | undefined> {
  let total: TokenUsage | undefined;
  for await (const { payload } of readJsonLines(transcriptPath, '"token_usage_record"')) {
    const usage = isObject(payload) ? payload.thread_token_usage : undefined;
    if (!isObject(usage)) continue;
    const cacheRead = count(usage.cached_input_tokens);
    const cacheWrite = count(usage.cache_write_input_tokens);
    total = {
      input: Math.max(0, count(usage.input_tokens) - cacheRead - cacheWrite),
      output: count(usage.output_tokens),
      cacheRead,
      cacheWrite
    };
  }
  return total;
}

export const codexAdapter: AgentAdapter = {
  parse: parseHook,
  formatAnswer: permissionDecision,
  readUsage,
  hidesPromptWhileAsking: true
};
