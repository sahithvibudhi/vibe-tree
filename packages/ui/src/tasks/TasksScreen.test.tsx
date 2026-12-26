import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  AgentKind,
  AgentRequest,
  AgentSession,
  AgentState,
  AgentStep,
  AgentTurn,
  Handoff,
  Task
} from '@vibetree/core';
import { TasksScreen } from './TasksScreen';
import type { TasksActions, TasksData } from './types';

const task = (id: string, changes: Partial<Task> = {}): Task => ({
  id,
  title: `Task ${id}`,
  projectPath: '/code/web',
  agent: 'claude',
  createdAt: Date.now(),
  ...changes
});

const started = (id: string, changes: Partial<Task> = {}): Task =>
  task(id, {
    startedAt: Date.now(),
    branch: `task-${id}`,
    worktreePath: `/code/web-${id}`,
    sessionId: `s-${id}`,
    ...changes
  });

const session = (id: string, changes: Partial<AgentSession>): AgentSession => ({
  id: `agent-${id}`,
  agent: 'claude',
  terminalId: `s-${id}`,
  cwd: `/code/web-${id}`,
  worktreePath: `/code/web-${id}`,
  state: 'working',
  startedAt: 1,
  updatedAt: 2,
  requests: [],
  ...changes
});

const states = (entries: Record<string, AgentState>) =>
  Object.fromEntries(
    Object.entries(entries).map(([id, state]) => [
      `s-${id}`,
      { worktreePath: `/code/web-${id}`, state }
    ])
  );

function show(
  changes: Partial<TasksData> = {},
  defaultAgent?: AgentKind,
  history: AgentTurn[] = []
) {
  const actions = {
    create: vi.fn<TasksActions['create']>(async (tasks) =>
      tasks.map(({ title }, index) => task(`new-${index}`, { title }))
    ),
    start: vi.fn(async () => {}),
    send: vi.fn(async () => {}),
    update: vi.fn(async () => {}),
    remove: vi.fn(async () => {}),
    loadHistory: vi.fn(async () => history),
    answer: vi.fn(async () => ({ success: true })),
    dismissHandoff: vi.fn(async () => {}),
    connectAgent: vi.fn(async () => {}),
    openTerminal: vi.fn(),
    openUrl: vi.fn()
  };
  const data: TasksData = {
    tasks: [],
    projects: [
      { path: '/code/web', name: 'web' },
      { path: '/code/api', name: 'api' }
    ],
    agents: [
      { kind: 'claude', name: 'Claude Code', installed: true, installUrl: '' },
      { kind: 'codex', name: 'Codex', installed: true, installUrl: '' },
      { kind: 'pi', name: 'Pi', installed: false, installUrl: '' }
    ],
    connections: [],
    states: {},
    sessions: [],
    handoffs: [],
    ...changes
  };
  render(<TasksScreen data={data} actions={actions} defaultAgent={defaultAgent} />);
  return actions;
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const click = (name: string | RegExp) => fireEvent.click(button(name));
const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => localStorage.clear());

describe('adding tasks', () => {
  it('starts one task per line with the chosen project and agent', async () => {
    const { create } = show();
    type('Project', '/code/api');
    type('Agent', 'codex');
    type('What should get done?', '- Fix login\n- Add export');
    click('Start 2 tasks');

    const shared = { projectPath: '/code/api', agent: 'codex', start: true };
    expect(create).toHaveBeenCalledWith([
      { title: 'Fix login', ...shared },
      { title: 'Add export', ...shared }
    ]);
    await waitFor(() => expect(screen.getByLabelText('What should get done?')).toHaveValue(''));
  });

  it('picks the default agent, or else the last one used', () => {
    const tasks = [task('old', { agent: 'codex' })];
    show({ tasks });
    expect(screen.getByLabelText('Agent')).toHaveValue('codex');
    cleanup();
    show({ tasks }, 'claude');
    expect(screen.getByLabelText('Agent')).toHaveValue('claude');
  });

  it('starts with the keyboard and saves for later', () => {
    const { create } = show();
    type('What should get done?', 'Fix login');
    fireEvent.keyDown(screen.getByLabelText('What should get done?'), {
      key: 'Enter',
      metaKey: true
    });
    expect(create).toHaveBeenLastCalledWith([expect.objectContaining({ start: true })]);
  });

  it('keeps the text when a task cannot be added', async () => {
    const { create } = show();
    create.mockRejectedValueOnce(new Error('Disk full'));
    type('What should get done?', 'Fix login');
    click('Save for later');

    expect(create).toHaveBeenCalledWith([expect.objectContaining({ start: false })]);
    expect(await screen.findByRole('alert')).toHaveTextContent('Disk full');
    expect(screen.getByLabelText('What should get done?')).toHaveValue('Fix login');
  });

  it('only saves tasks when no agent is installed', () => {
    show({ agents: [{ kind: 'pi', name: 'Pi', installed: false, installUrl: '' }] });
    type('What should get done?', 'Fix login');
    expect(button('Start task')).toBeDisabled();
    expect(button('Save for later')).toBeEnabled();
    expect(screen.getByText(/found none of these agents/)).toBeInTheDocument();
  });

  it('names the file before connecting an agent', () => {
    const { connectAgent } = show({
      connections: [
        { agent: 'claude', connected: false, configPath: '/home/sam/.claude/settings.json' }
      ]
    });
    expect(screen.getByText('~/.claude/settings.json')).toBeInTheDocument();
    click('Connect');
    expect(connectAgent).toHaveBeenCalledWith('claude');
  });
});

describe('the task list', () => {
  const titles = (project: string) =>
    within(screen.getByRole('region', { name: project }))
      .queryAllByRole('button', { name: /^Task/ })
      .map((row) => row.textContent?.match(/^Task \w+/)?.[0]);

  const inApi = { projectPath: '/code/api' };

  it('lists tasks under their project, what needs the user first', () => {
    show({
      tasks: [
        task('later'),
        started('busy'),
        started('closed'),
        started('ended', { startedAt: 2, createdAt: 2 }),
        started('blocked', { startedAt: 1, createdAt: 1 }),
        task('other', inApi),
        task('gone', { projectPath: '/code/removed' })
      ],
      states: states({ busy: 'working', blocked: 'needs-input', ended: 'done' })
    });

    expect(titles('web')).toEqual([
      'Task blocked',
      'Task ended',
      'Task busy',
      'Task closed',
      'Task later'
    ]);
    expect(titles('api')).toEqual(['Task other']);
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent?.trim())).toEqual([
      'web 2 need you',
      'api',
      'removed'
    ]);
  });

  it('says what state each task is in', () => {
    show({ tasks: [started('a')], states: states({ a: 'needs-input' }) });
    expect(button(/^Task a Needs you/)).toBeInTheDocument();
  });

  it('leaves out projects without tasks', () => {
    show({ tasks: [task('a')] });
    expect(screen.queryByRole('region', { name: 'api' })).toBeNull();
  });

  it('folds a project and remembers it', () => {
    const tasks = [started('a'), task('b', inApi)];
    const data = { tasks, states: states({ a: 'needs-input' }) };
    show(data);
    click('web 1 needs you');
    expect(titles('web')).toEqual([]);
    expect(titles('api')).toEqual(['Task b']);

    cleanup();
    show(data);
    expect(button('web 1 needs you')).toHaveAttribute('aria-expanded', 'false');
    expect(titles('web')).toEqual([]);
  });

  it('hides finished tasks when folded, even the selected one', () => {
    show({ tasks: [started('old', { doneAt: 1 })] });
    click('1 done');
    click(/^Task old/);
    click('1 done');
    expect(titles('web')).toEqual([]);
    expect(button('1 done')).toHaveAttribute('aria-expanded', 'false');
  });

  it('folds everything in a project, including the selected and finished tasks', () => {
    show({ tasks: [task('a'), started('old', { doneAt: 1 })] });
    click('1 done');
    click(/^Task old/);
    click('web');
    expect(titles('web')).toEqual([]);
    expect(screen.queryByRole('button', { name: '1 done' })).toBeNull();

    click('web');
    expect(titles('web')).toEqual(['Task a', 'Task old']);
  });

  it('tucks finished tasks away until asked', () => {
    show({ tasks: [task('a'), started('old', { doneAt: 1 })] });
    expect(titles('web')).toEqual(['Task a']);
    click('1 done');
    expect(titles('web')).toEqual(['Task a', 'Task old']);
  });

  it('starts a saved task from its row', () => {
    const { start } = show({ tasks: [task('a')] });
    click('Start Task a');
    expect(start).toHaveBeenCalledWith('a');
  });
});

describe('a task that needs the user', () => {
  const blockedBy = (request: AgentRequest) => ({
    tasks: [started('a')],
    states: states({ a: 'needs-input' }),
    sessions: [session('a', { state: 'needs-input', requests: [request] })]
  });

  const approval: AgentRequest = {
    id: 'r1',
    kind: 'approval',
    tool: 'Bash',
    summary: 'npm test',
    createdAt: 1
  };

  it('approves and denies tool calls', async () => {
    const { answer } = show(blockedBy(approval));
    click(/^Task a/);
    expect(screen.getByText('npm test')).toBeInTheDocument();
    click('Allow');
    await waitFor(() => expect(button('Deny')).toBeEnabled());
    click('Deny');
    expect(answer.mock.calls).toEqual([
      ['r1', { behavior: 'allow' }],
      ['r1', { behavior: 'deny' }]
    ]);
  });

  it('shows the change an agent asks to make', () => {
    show(
      blockedBy({
        ...approval,
        tool: 'Edit',
        summary: 'src/cart.ts',
        edit: { before: 'return price;', after: 'return price * quantity;' }
      })
    );
    click(/^Task a/);
    const request = within(screen.getByRole('region', { name: 'Approval' }));
    expect(request.getByText('src/cart.ts')).toBeInTheDocument();
    expect(request.getByText('return price;')).toBeInTheDocument();
    expect(request.getByText('return price * quantity;')).toBeInTheDocument();
  });

  it('formats a plan and shows anything else as it is', () => {
    const summary = '## Plan\n\n1. Add a **test**';
    show(blockedBy({ ...approval, tool: 'ExitPlanMode', summary, isPlan: true }));
    click(/^Task a.*Plan: Plan/);
    expect(screen.getByText(/asks you to approve a plan/)).toBeInTheDocument();
    expect(screen.getByText('test').tagName).toBe('STRONG');
    cleanup();

    show(blockedBy({ ...approval, summary: 'rm **/*.log **/*.tmp' }));
    click(/^Task a/);
    expect(screen.getByText('rm **/*.log **/*.tmp')).toBeInTheDocument();
  });

  it('hands an approval back to the terminal', async () => {
    const { answer, openTerminal } = show(blockedBy(approval));
    click(/^Task a/);
    click('Answer in terminal');
    expect(answer).toHaveBeenCalledWith('r1', { behavior: 'ask-in-terminal' });
    await waitFor(() => expect(openTerminal).toHaveBeenCalled());
  });

  it('says when someone else answered first', async () => {
    const { answer } = show(blockedBy(approval));
    answer.mockResolvedValueOnce({ success: false });
    click(/^Task a/);
    click('Allow');
    expect(await screen.findByRole('alert')).toHaveTextContent('already answered');
  });

  it('answers every question at once', () => {
    const options = [{ label: 'One' }, { label: 'Two' }];
    const { answer } = show(
      blockedBy({
        id: 'r2',
        kind: 'question',
        createdAt: 1,
        questions: [
          { question: 'Pick one', multiSelect: false, options },
          { question: 'Pick some', multiSelect: true, options }
        ]
      })
    );
    click(/^Task a/);
    const pick = (question: string, label: string) =>
      fireEvent.click(within(screen.getByRole('group', { name: question })).getByLabelText(label));

    pick('Pick one', 'One');
    pick('Pick one', 'Two');
    expect(button('Send answer')).toBeDisabled();
    pick('Pick some', 'One');
    pick('Pick some', 'Two');
    click('Send answer');
    expect(answer).toHaveBeenCalledWith('r2', {
      behavior: 'answer',
      answers: { 'Pick one': 'Two', 'Pick some': 'One, Two' }
    });
  });

  it('shows handed over reviews and messages, even while the agent works on', () => {
    const base = { agent: 'claude', worktreePath: '/code/web-a', createdAt: 1 } as const;
    const handoffs: Handoff[] = [
      { ...base, id: 'h1', kind: 'review', title: 'Prorate seats', url: 'https://example.com/1' },
      { ...base, id: 'h2', kind: 'message', to: 'Priya', channel: 'Slack', body: 'Hi Priya' },
      { ...base, id: 'h3', kind: 'review', title: 'Elsewhere', worktreePath: '/other' }
    ];
    const { openUrl, dismissHandoff } = show({
      tasks: [started('a')],
      states: states({ a: 'working' }),
      handoffs
    });
    click(/^Task a.*Review: Prorate seats/);
    click('Open review');
    click('Sent');
    expect(openUrl).toHaveBeenCalledWith('https://example.com/1');
    expect(dismissHandoff).toHaveBeenCalledWith('h2');
    expect(screen.queryByText('Elsewhere')).not.toBeInTheDocument();
  });
});

describe('a task that is starting', () => {
  it('offers its terminal once the agent has one', () => {
    show({ tasks: [started('a', { sessionId: undefined })] });
    fireEvent.click(screen.getByRole('button', { name: /^Task a/ }));
    expect(screen.queryByRole('button', { name: 'Open terminal' })).toBeNull();
    expect(screen.queryByRole('textbox', { name: 'Message Claude Code' })).toBeNull();
  });
});

describe('what an agent wrote', () => {
  it('formats its last reply and opens the links in it', () => {
    const lastMessage = '**Done**: see [the fix](https://example.com/2)\n\n- Added a test';
    const { openUrl } = show({
      tasks: [started('a')],
      states: states({ a: 'done' }),
      sessions: [session('a', { state: 'done', lastMessage })]
    });
    click(/^Task a.*Done: see the fix/);
    const reply = within(screen.getByRole('region', { name: 'Agent' }));
    expect(reply.getByText('Done').tagName).toBe('STRONG');
    expect(reply.getByRole('listitem')).toHaveTextContent('Added a test');
    fireEvent.click(reply.getByRole('link', { name: 'the fix' }));
    expect(openUrl).toHaveBeenCalledWith('https://example.com/2');
  });

  it('formats a review summary but not a message to send', () => {
    const base = { agent: 'claude', worktreePath: '/code/web-a', createdAt: 1 } as const;
    show({
      tasks: [started('a')],
      states: states({ a: 'done' }),
      handoffs: [
        { ...base, id: 'h1', kind: 'review', title: 'Prorate', summary: 'Check `cart.ts`' },
        { ...base, id: 'h2', kind: 'message', to: 'Priya', body: 'It is **live**' }
      ]
    });
    click(/^Task a/);
    expect(screen.getByText('cart.ts').tagName).toBe('CODE');
    expect(screen.getByText('It is **live**')).toBeInTheDocument();
  });
});

describe('steps and history', () => {
  const step = (id: string, status: AgentStep['status'], completedAt?: number): AgentStep => ({
    id,
    title: `Step ${id}`,
    status,
    completedAt
  });
  const first: AgentTurn = {
    id: 't1',
    startedAt: 10,
    prompt: 'Improve the cart',
    reply: 'Two are **done**',
    steps: [step('1', 'completed', 11), step('2', 'completed', 12), step('3', 'pending')]
  };
  const second: AgentTurn = {
    id: 't2',
    startedAt: 20,
    prompt: 'Go on',
    steps: [...first.steps.slice(0, 2), step('3', 'in-progress')]
  };
  const working = {
    tasks: [started('a')],
    states: states({ a: 'working' }),
    sessions: [session('a', { turn: second, lastMessage: first.reply })]
  };

  it('shows the state of each step while the agent works', () => {
    show(working);
    click(/^Task a.*2 of 3 done: Step 3/);
    const agent = within(screen.getByRole('region', { name: 'Agent' }));
    expect(agent.getByText('2 of 3 done')).toBeInTheDocument();
    const icons = agent.getAllByRole('img').map((icon) => icon.getAttribute('aria-label'));
    expect(icons).toEqual(['Done', 'Done', 'In progress']);
    expect(agent.queryByText(/Two are/)).toBeNull();
  });

  it('keeps earlier turns with what each one finished', async () => {
    show(working, undefined, [first, second]);
    click(/^Task a/);
    const earlier = within(await screen.findByRole('region', { name: 'Earlier' }));
    expect(earlier.getAllByRole('button')).toHaveLength(1);
    fireEvent.click(earlier.getByRole('button', { name: /Improve the cart 2 steps done/ }));
    expect(earlier.getAllByRole('img', { name: 'Done' })).toHaveLength(2);
    expect(earlier.queryByText('Step 3')).toBeNull();
    expect(earlier.getByText('done').tagName).toBe('STRONG');
  });

  it('still shows everything once the task is done and its agent is gone', async () => {
    const last = { ...second, reply: 'All three done', steps: [step('3', 'completed', 21)] };
    show({ tasks: [started('a', { doneAt: Date.now() })] }, undefined, [first, last]);
    click('1 done');
    click(/^Task a/);
    const agent = within(screen.getByRole('region', { name: 'Agent' }));
    expect(await agent.findByText('All three done')).toBeInTheDocument();
    expect(agent.getByText('1 of 1 done')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Improve the cart/ })).toBeInTheDocument();
  });
});

describe('following up', () => {
  const finished = { tasks: [started('a')], states: states({ a: 'done' }) };

  it('sends the next step and clears the box', async () => {
    const { send } = show(finished);
    click(/^Task a/);
    type('Message Claude Code', 'Add a test');
    click('Send');
    expect(send).toHaveBeenCalledWith('a', 'Add a test');
    await waitFor(() => expect(screen.getByLabelText('Message Claude Code')).toHaveValue(''));
  });

  it('keeps the message when the agent cannot take it', async () => {
    const { send } = show(finished);
    send.mockRejectedValueOnce(new Error('Reply in its terminal'));
    click(/^Task a/);
    type('Message Claude Code', 'Add a test');
    click('Send');
    expect(await screen.findByRole('alert')).toHaveTextContent('Reply in its terminal');
    expect(screen.getByLabelText('Message Claude Code')).toHaveValue('Add a test');
  });

  it('removes a finished task', () => {
    const { remove } = show({ tasks: [started('a', { doneAt: 1 })] });
    click('1 done');
    click(/^Task a/);
    click('Hold to remove');
    expect(remove).toHaveBeenCalledWith('a');
  });

  it('marks a task done', () => {
    const { update } = show(finished);
    click(/^Task a/);
    click('Mark done');
    expect(update).toHaveBeenCalledWith('a', { done: true });
  });

  it('explains a failed start and tries again', () => {
    const { start } = show({ tasks: [task('a', { startedAt: 1, error: 'Not a git repository' })] });
    click(/^Task a/);
    expect(screen.getAllByText('Not a git repository')).toHaveLength(2);
    click('Try again');
    expect(start).toHaveBeenCalledWith('a');
  });
});
