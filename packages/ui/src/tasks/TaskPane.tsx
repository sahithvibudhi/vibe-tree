import React, { useState } from 'react';
import type { TaskStatus } from '@vibetree/core';
import { Coconut } from '../character/Coconut';
import { moodOf } from '../character/mood';
import { CopyButton } from '../controls/CopyButton';
import { HoldButton } from '../controls/HoldButton';
import { RollingNumber } from '../controls/RollingNumber';
import { Spinner } from '../controls/Spinner';
import { Markdown } from '../markdown/Markdown';
import { formatTokens, type TaskView } from './describe';
import { EarlierTurns } from './EarlierTurns';
import { HandoffCard } from './HandoffCard';
import { RequestCard } from './RequestCard';
import { field, plainButton, primaryButton } from '../controls/styles';
import { StepList } from './StepList';
import { countDone, useTurns } from './turns';
import type { TasksActions } from './types';
import { useAction } from '../controls/useAction';

interface TaskPaneProps {
  view: TaskView;
  now: number;
  actions: TasksActions;
}

const STATUS_LINE: Record<TaskStatus, (agent: string) => string> = {
  'needs-input': (agent) => `${agent} is waiting for you`,
  failed: () => 'This task did not start',
  finished: (agent) => `${agent} finished its turn`,
  working: (agent) => `${agent} is working`,
  starting: () => 'Setting up a worktree',
  paused: (agent) => `${agent} is not running`,
  later: (agent) => `Saved for ${agent}`,
  done: () => 'Done'
};

export const TaskPane: React.FC<TaskPaneProps> = ({ view, now, actions }) => {
  const { task, status, session, handoffs, projectName, agentName } = view;
  const { busy, error, run } = useAction();
  const { current, earlier } = useTurns(task.id, session?.turn, actions.loadHistory);
  const steps = current?.steps ?? [];
  const requests = session?.requests ?? [];
  const usage = session?.usage;
  // Until the agent's terminal exists, opening it would start a second, empty one
  const hasTerminal = task.worktreePath !== undefined && status !== 'starting';
  const lastReply = current ? current.reply : session?.lastMessage;
  const report =
    status === 'working'
      ? (session?.headline ?? lastReply)
      : (lastReply ?? session?.lastMessage ?? session?.headline);
  const canStart = status === 'later' || status === 'failed';

  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto px-8 py-6">
        <div className="max-w-[760px]">
          <header className="mb-6 flex items-start gap-3">
            <Coconut mood={moodOf(status)} size={72} className="-mt-2 mr-1.5" />
            <div className="min-w-0 flex-1">
              <h1 className="select-text break-words text-title">{task.title}</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {task.branch && (
                  <>
                    <CopyButton text={task.branch} /> in{' '}
                  </>
                )}
                {projectName}
              </p>
            </div>
            {canStart && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void run(() => actions.start(task.id))}
                className={primaryButton}
              >
                {busy && <Spinner />}
                {status === 'failed' ? 'Try again' : 'Start task'}
              </button>
            )}
            {(canStart || status === 'done') && (
              <HoldButton
                disabled={busy}
                onHold={() => void run(() => actions.remove(task.id))}
                className={plainButton}
              >
                Hold to remove
              </HoldButton>
            )}
            {status !== 'later' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void run(() => actions.update(task.id, { done: status !== 'done' }))}
                className={plainButton}
              >
                {status === 'done' ? 'Reopen' : 'Mark done'}
              </button>
            )}
          </header>

          {requests.map((request) => (
            <RequestCard
              key={request.id}
              request={request}
              agentName={agentName}
              answer={actions.answer}
              openUrl={actions.openUrl}
              onAnswerInTerminal={() => actions.openTerminal(task)}
            />
          ))}
          {handoffs.map((handoff) => (
            <HandoffCard
              key={handoff.id}
              handoff={handoff}
              dismissHandoff={actions.dismissHandoff}
              openUrl={actions.openUrl}
            />
          ))}

          <section aria-label="Agent" className="rounded-lg border bg-card">
            <div className="flex min-h-[46px] items-center gap-3 px-3.5">
              <p className="min-w-0 flex-1 truncate text-sm font-semibold">
                {STATUS_LINE[status](agentName)}
                {usage && (
                  <span className="ml-2 text-xs font-normal text-muted-foreground">
                    <RollingNumber>
                      {formatTokens(
                        usage.input + usage.output + usage.cacheRead + usage.cacheWrite
                      )}
                    </RollingNumber>
                  </span>
                )}
              </p>
              {steps.length > 0 && (
                <span className="flex-none text-xs tabular-nums text-muted-foreground">
                  {countDone(steps)} of {steps.length} done
                </span>
              )}
              {hasTerminal && (
                <button
                  type="button"
                  onClick={() => actions.openTerminal(task)}
                  className={plainButton}
                >
                  Open terminal
                </button>
              )}
            </div>
            {steps.length > 0 && (
              <div className="border-t px-3.5 py-3">
                <StepList steps={steps} active={status === 'working'} />
              </div>
            )}
            {task.error ? (
              <p className="select-text whitespace-pre-wrap break-words border-t px-3.5 py-3 text-sm leading-relaxed text-destructive">
                {task.error}
              </p>
            ) : (
              report && (
                <div className="border-t px-3.5 py-3">
                  <Markdown text={report} openUrl={actions.openUrl} />
                </div>
              )
            )}
          </section>
          <EarlierTurns turns={earlier} now={now} openUrl={actions.openUrl} />
          {error && (
            <p role="alert" className="mt-3 text-sm text-destructive">
              {error}
            </p>
          )}
        </div>
      </div>
      {hasTerminal && !task.error && (
        <MessageForm agentName={agentName} send={(message) => actions.send(task.id, message)} />
      )}
    </div>
  );
};

interface MessageFormProps {
  agentName: string;
  send: (message: string) => Promise<unknown>;
}

const MessageForm: React.FC<MessageFormProps> = ({ agentName, send }) => {
  const [message, setMessage] = useState('');
  const { busy, error, run } = useAction();

  return (
    <form
      className="flex-none border-t px-8 py-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!message.trim()) return;
        void run(() => send(message)).then((sent) => {
          if (sent) setMessage('');
        });
      }}
    >
      {error && (
        <p role="alert" className="mb-2 text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex max-w-[760px] gap-2">
        <input
          aria-label={`Message ${agentName}`}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          placeholder={`Tell ${agentName} what to do next`}
          className={`${field} h-[34px] min-w-0 flex-1 px-3`}
        />
        <button
          type="submit"
          disabled={busy || !message.trim()}
          className={`${plainButton} h-[34px]`}
        >
          Send
        </button>
      </div>
    </form>
  );
};
