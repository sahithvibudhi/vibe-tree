import type { AgentState, AgentStates } from '../types';

// Most attention-worthy first
const URGENCY: AgentState[] = ['needs-input', 'working', 'done', 'idle'];

export function mostUrgentState(states: AgentState[]): AgentState | null {
  return URGENCY.find((state) => states.includes(state)) ?? null;
}

/**
 * Collapses per-session states into one per worktree, so a worktree with
 * several sessions shows the one that most needs attention.
 */
export function agentStatesByWorktree(sessions: AgentStates): Record<string, AgentState> {
  const byWorktree: Record<string, AgentState> = {};
  for (const { worktreePath, state } of Object.values(sessions)) {
    const current = byWorktree[worktreePath];
    byWorktree[worktreePath] = current ? mostUrgentState([current, state])! : state;
  }
  return byWorktree;
}

export function countAgentStates(states: AgentState[]): Record<AgentState, number> {
  const counts: Record<AgentState, number> = { idle: 0, working: 0, 'needs-input': 0, done: 0 };
  for (const state of states) counts[state] += 1;
  return counts;
}
