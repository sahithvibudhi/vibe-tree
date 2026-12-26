import type { AgentStep, AgentStepStatus } from '@vibetree/core';
import { isObject, text } from './json';

/** What a report does to the agent's list. Some agents send the whole list, others one entry */
export type StepChange =
  | { type: 'replace'; steps: Array<Pick<AgentStep, 'title' | 'status'>> }
  | { type: 'add'; id: string; title: string }
  | { type: 'update'; id: string; title?: string; status?: AgentStepStatus }
  | { type: 'remove'; id: string };

const STATUSES: Record<string, AgentStepStatus> = {
  pending: 'pending',
  in_progress: 'in-progress',
  completed: 'completed'
};

const byId = (a: AgentStep, b: AgentStep) => a.id.localeCompare(b.id, undefined, { numeric: true });

function withStatus(step: AgentStep, status: AgentStepStatus, now: number): AgentStep {
  if (step.status === status) return step;
  return { ...step, status, completedAt: status === 'completed' ? now : undefined };
}

export function applyStepChange(steps: AgentStep[], change: StepChange, now: number): AgentStep[] {
  switch (change.type) {
    case 'replace':
      return change.steps.map(({ title, status }, index) => {
        const known = steps.find((step) => step.title === title && step.status === status);
        const step: AgentStep = { id: String(index + 1), title, status: 'pending' };
        return withStatus(step, status, known?.completedAt ?? now);
      });
    case 'add':
      // Hooks run side by side, so entries can arrive out of order
      return [
        ...steps.filter(({ id }) => id !== change.id),
        { id: change.id, title: change.title, status: 'pending' as const }
      ].sort(byId);
    case 'update':
      return steps.map((step) =>
        step.id === change.id
          ? withStatus(
              { ...step, title: change.title ?? step.title },
              change.status ?? step.status,
              now
            )
          : step
      );
    case 'remove':
      return steps.filter(({ id }) => id !== change.id);
  }
}

/** Reads a whole list. Entries without a known status, such as cancelled ones, are left out */
export function parseStepList(list: unknown, titleField: string): StepChange | undefined {
  if (!Array.isArray(list)) return undefined;
  return {
    type: 'replace',
    steps: list.filter(isObject).flatMap((entry) => {
      const title = text(entry[titleField]);
      const status = STATUSES[String(entry.status)];
      return title && status ? [{ title, status }] : [];
    })
  };
}

/** Reads the calls Claude Code and Codex make to keep their list */
export function parseStepCall(
  tool: string,
  input: unknown,
  response: unknown
): StepChange | undefined {
  if (!isObject(input)) return undefined;
  switch (tool) {
    case 'update_plan':
      return parseStepList(input.plan, 'step');
    case 'TodoWrite':
      return parseStepList(input.todos, 'content');
    case 'TaskCreate': {
      const task = isObject(response) && isObject(response.task) ? response.task : {};
      const id = text(task.id);
      const title = text(task.subject);
      return id && title ? { type: 'add', id, title } : undefined;
    }
    case 'TaskUpdate': {
      const id =
        isObject(response) && response.success === true ? text(response.taskId) : undefined;
      if (!id) return undefined;
      if (input.status === 'deleted') return { type: 'remove', id };
      return {
        type: 'update',
        id,
        title: text(input.subject),
        status: STATUSES[String(input.status)]
      };
    }
    default:
      return undefined;
  }
}
