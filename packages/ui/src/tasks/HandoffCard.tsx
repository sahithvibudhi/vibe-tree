import React, { useState } from 'react';
import type { Handoff } from '@vibetree/core';
import { card, plainButton, primaryButton } from '../controls/styles';
import { Markdown } from '../markdown/Markdown';
import type { TasksActions } from './types';

interface HandoffCardProps extends Pick<TasksActions, 'dismissHandoff' | 'openUrl'> {
  handoff: Handoff;
}

export const HandoffCard: React.FC<HandoffCardProps> = ({ handoff, dismissHandoff, openUrl }) => {
  const [copied, setCopied] = useState(false);
  const { id } = handoff;
  const url = handoff.kind === 'review' ? handoff.url : undefined;

  return (
    <section aria-label={handoff.kind === 'review' ? 'Review' : 'Message'} className="pb-6">
      <h2 className="text-[15px] font-semibold leading-6">
        {handoff.kind === 'review' ? handoff.title : `Send to ${handoff.to}`}
        {handoff.kind === 'message' && handoff.channel && (
          <span className="ml-2 text-xs font-normal text-muted-foreground">{handoff.channel}</span>
        )}
      </h2>
      {handoff.kind === 'review' ? (
        handoff.summary && (
          <div className="mt-1 max-w-[66ch] text-muted-foreground">
            <Markdown text={handoff.summary} openUrl={openUrl} />
          </div>
        )
      ) : (
        <p
          className={`${card} mt-2 select-text whitespace-pre-wrap px-3.5 py-3 text-sm leading-relaxed`}
        >
          {handoff.body}
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {url && (
          <button type="button" onClick={() => openUrl(url)} className={primaryButton}>
            Open review
          </button>
        )}
        {handoff.kind === 'message' && (
          <button
            type="button"
            onClick={() =>
              void navigator.clipboard.writeText(handoff.body).then(() => setCopied(true))
            }
            className={primaryButton}
          >
            {copied ? 'Copied' : 'Copy message'}
          </button>
        )}
        <button type="button" onClick={() => void dismissHandoff(id)} className={plainButton}>
          {handoff.kind === 'review' ? 'Reviewed' : 'Sent'}
        </button>
      </div>
    </section>
  );
};
