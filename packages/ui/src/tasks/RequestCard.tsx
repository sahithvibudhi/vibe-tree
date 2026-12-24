import React, { useState } from 'react';
import type {
  AgentAnswer,
  AgentApprovalRequest,
  AgentQuestion,
  AgentRequest
} from '@vibetree/core';
import { card, plainButton, primaryButton } from '../controls/styles';
import { Markdown } from '../markdown/Markdown';
import { EditPreview } from './EditPreview';
import type { TasksActions } from './types';
import { useAction } from '../controls/useAction';

interface RequestCardProps extends Pick<TasksActions, 'answer' | 'openUrl'> {
  request: AgentRequest;
  agentName: string;
  onAnswerInTerminal: () => void;
}

function approvalTitle({ tool, edit, isPlan }: AgentApprovalRequest): string {
  if (isPlan) return 'asks you to approve a plan';
  return edit ? 'asks to change a file' : `asks to use ${tool}`;
}

export const RequestCard: React.FC<RequestCardProps> = ({
  request,
  agentName,
  answer,
  openUrl,
  onAnswerInTerminal
}) => {
  const [picked, setPicked] = useState<Record<string, string[]>>({});
  const { busy, error, run } = useAction();

  const reply = (value: AgentAnswer) =>
    run(async () => {
      const { success } = await answer(request.id, value);
      if (!success) throw new Error('This was already answered somewhere else.');
    });

  const toggle = ({ question, multiSelect }: AgentQuestion, label: string) =>
    setPicked((current) => {
      const labels = current[question] ?? [];
      if (!multiSelect) return { ...current, [question]: [label] };
      return {
        ...current,
        [question]: labels.includes(label)
          ? labels.filter((other) => other !== label)
          : [...labels, label]
      };
    });

  const isQuestion = request.kind === 'question';
  const complete =
    isQuestion && request.questions.every(({ question }) => (picked[question] ?? []).length > 0);

  return (
    <section aria-label={isQuestion ? 'Question' : 'Approval'} className="pb-6">
      {isQuestion ? (
        request.questions.map((question) => (
          <QuestionOptions
            key={question.question}
            question={question}
            picked={picked[question.question] ?? []}
            onToggle={(label) => toggle(question, label)}
          />
        ))
      ) : (
        <>
          <h2 className="text-[15px] font-semibold leading-6">
            {agentName} {approvalTitle(request)}
          </h2>
          {request.edit ? (
            <EditPreview file={request.summary} edit={request.edit} />
          ) : request.isPlan ? (
            <div className={`${card} mt-2 px-3.5 py-3`}>
              <Markdown text={request.summary} openUrl={openUrl} />
            </div>
          ) : (
            <pre
              className={`${card} mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words px-3.5 py-2.5 font-mono text-xs leading-relaxed`}
            >
              {request.summary}
            </pre>
          )}
        </>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {isQuestion ? (
          <button
            type="button"
            disabled={busy || !complete}
            onClick={() =>
              void reply({
                behavior: 'answer',
                answers: Object.fromEntries(
                  Object.entries(picked).map(([question, labels]) => [question, labels.join(', ')])
                )
              })
            }
            className={primaryButton}
          >
            Send answer
          </button>
        ) : (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => void reply({ behavior: 'allow' })}
              className={primaryButton}
            >
              Allow
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void reply({ behavior: 'deny' })}
              className={plainButton}
            >
              Deny
            </button>
          </>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            void reply({ behavior: 'ask-in-terminal' }).then((sent) => {
              if (sent) onAnswerInTerminal();
            })
          }
          className={plainButton}
        >
          Answer in terminal
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
};

interface QuestionOptionsProps {
  question: AgentQuestion;
  picked: string[];
  onToggle: (label: string) => void;
}

const QuestionOptions: React.FC<QuestionOptionsProps> = ({ question, picked, onToggle }) => (
  <fieldset className="mb-4 last:mb-0">
    <legend className="text-[15px] font-semibold leading-6">{question.question}</legend>
    <div className={`${card} mt-2 divide-y`}>
      {question.options.map(({ label, description }) => (
        <label
          key={label}
          className="flex min-h-[46px] items-center gap-3 px-3.5 py-2 focus-within:ring-2 focus-within:ring-inset focus-within:ring-ring has-[:checked]:bg-accent"
        >
          <input
            type={question.multiSelect ? 'checkbox' : 'radio'}
            name={question.question}
            checked={picked.includes(label)}
            onChange={() => onToggle(label)}
            className="h-4 w-4 flex-none accent-ring outline-none"
          />
          <span className="min-w-0">
            <span className="block text-sm font-semibold">{label}</span>
            {description && (
              <span className="block text-xs text-muted-foreground">{description}</span>
            )}
          </span>
        </label>
      ))}
    </div>
  </fieldset>
);
