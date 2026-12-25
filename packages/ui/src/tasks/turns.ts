import { useEffect, useState } from 'react';
import type { AgentStep, AgentTurn } from '@vibetree/core';

/** Unfinished lists carry over between turns, so a turn also holds steps done before it */
export function finishedIn({ steps, startedAt }: AgentTurn): AgentStep[] {
  return steps.filter(({ completedAt }) => completedAt !== undefined && completedAt >= startedAt);
}

export function countDone(steps: AgentStep[]): number {
  return steps.filter(({ status }) => status === 'completed').length;
}

/** "3 of 10 done: Write the tests", or nothing for an agent that keeps no list */
export function stepProgress(steps: AgentStep[] = []): string | undefined {
  if (steps.length === 0) return undefined;
  const current = steps.find(({ status }) => status === 'in-progress');
  return `${countDone(steps)} of ${steps.length} done${current ? `: ${current.title}` : ''}`;
}

/** A task's latest turn, live while its agent runs, and the ones before it */
export function useTurns(
  taskId: string,
  live: AgentTurn | undefined,
  load: (taskId: string) => Promise<AgentTurn[]>
): { current?: AgentTurn; earlier: AgentTurn[] } {
  const [saved, setSaved] = useState<AgentTurn[]>([]);
  const liveId = live?.id;

  useEffect(() => {
    let stale = false;
    load(taskId).then(
      (turns) => {
        if (!stale) setSaved(turns);
      },
      (error) => console.warn('Could not load the history of this task:', error)
    );
    return () => {
      stale = true;
    };
  }, [taskId, liveId, load]);

  const current = live ?? saved.at(-1);
  return { current, earlier: saved.filter(({ id }) => id !== current?.id) };
}
