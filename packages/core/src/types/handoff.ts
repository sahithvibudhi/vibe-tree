import type { AgentKind } from './agent-report';

interface HandoffBase {
  id: string;
  agent: AgentKind;
  worktreePath: string;
  /** Epoch milliseconds */
  createdAt: number;
}

/** Finished work an agent wants the user to look at */
export interface ReviewHandoff extends HandoffBase {
  kind: 'review';
  title: string;
  summary?: string;
  /** A pull request or preview, when there is one. Always http or https */
  url?: string;
}

/** A message an agent wrote for the user to send */
export interface MessageHandoff extends HandoffBase {
  kind: 'message';
  to: string;
  /** Where it should go, such as Slack or email */
  channel?: string;
  body: string;
}

/** Something an agent leaves for the user, kept until the user dismisses it */
export type Handoff = ReviewHandoff | MessageHandoff;
