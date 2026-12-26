export const SAMPLE_TASKS = [
  {
    id: 'seats',
    title: 'Prorate removed seats',
    branch: 'prorate-removed-seats',
    state: 'question',
    line: 'Should the unused amount be refunded?'
  },
  {
    id: 'csv',
    title: 'Export the sales report as CSV',
    branch: 'export-the-sales-report-as-csv',
    state: 'approval',
    line: 'Asks to use Bash: npm test'
  },
  {
    id: 'cap',
    title: 'Cap discounts at 100%',
    branch: 'cap-discounts-at-100',
    state: 'review',
    line: 'Capped discounts at 100%',
    result: 'Capped discounts at 100% so the total never goes negative.'
  },
  {
    id: 'hooks',
    title: 'Retry failed webhooks',
    branch: 'retry-failed-webhooks',
    state: 'working',
    result:
      'Failed deliveries are now retried three times, waiting longer each time. All tests pass.'
  }
];

export const ANSWERS = [
  {
    label: 'Credit',
    detail: 'Take it off future invoices.',
    result: 'Removed seats now add credit to the next invoice. All tests pass.'
  },
  {
    label: 'Refund',
    detail: 'Send the money back through the payment processor.',
    result: 'Removed seats now send a refund. All tests pass.'
  },
  {
    label: 'Both, let the caller choose',
    detail: 'removeSeat() takes a refund or credit option.',
    result: 'removeSeat() now takes a refund or credit option. All tests pass.'
  }
];

const change = (tasks, id, fields) =>
  tasks.map((task) => (task.id === id ? { ...task, ...fields } : task));

export const needsYou = (task) => ['question', 'approval', 'review'].includes(task.state);

export const answerQuestion = (tasks, id, choice) =>
  change(tasks, id, { state: 'working', result: ANSWERS[choice].result });

export const answerApproval = (tasks, id, allowed) =>
  change(tasks, id, {
    state: 'working',
    result: allowed
      ? 'Added a CSV export for the sales report. All tests pass.'
      : 'Added a CSV export for the sales report. I did not run the tests.'
  });

export const finishTurn = (tasks, id) => {
  const { result } = tasks.find((task) => task.id === id);
  return change(tasks, id, { state: 'review', line: result });
};

export const markDone = (tasks, id) => change(tasks, id, { state: 'done' });

export const isAllDone = (tasks) => tasks.every((task) => task.state === 'done');

/** The task to show after an answer: one that needs you, else one still running */
export const nextTask = (tasks) =>
  tasks.find(needsYou) ?? tasks.find((task) => task.state === 'working') ?? tasks[0];
