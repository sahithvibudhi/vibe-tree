import type { TaskView } from '../tasks/describe';

/** Tasks finished since midnight, or 0 while anything still runs or waits for the user */
export function finishedToday(views: TaskView[], now: number): number {
  const isBusy = views.some(({ group }) => group === 'needs-you' || group === 'working');
  if (isBusy) return 0;
  const midnight = new Date(now).setHours(0, 0, 0, 0);
  return views.filter(({ task }) => (task.doneAt ?? 0) >= midnight).length;
}
