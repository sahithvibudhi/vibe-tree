import { text, type Json } from './json';
import type { NewHandoff } from './HandoffStore';
import type { McpTool } from './mcp';

const string = (description: string) => ({ type: 'string', description });

function required(input: Json, field: string): string {
  const value = text(input[field]);
  if (!value) throw new Error(`"${field}" is required`);
  return value;
}

function webUrl(value: unknown): string | undefined {
  const url = text(value);
  if (url && !/^https?:\/\//i.test(url)) throw new Error('"url" must start with https://');
  return url;
}

export const HANDOFF_INSTRUCTIONS =
  'VibeTree shows the user the work of all their agents in one place. Call request_review when work is ready for them to look at, draft_message for a message they should send themselves, and report_status when you start a new part of a longer task.';

export interface HandoffTarget {
  add(handoff: NewHandoff): Promise<unknown>;
  setHeadline(headline: string): void;
}

/** What an agent can tell VibeTree that its hooks cannot */
export function handoffTools({ add, setHeadline }: HandoffTarget): Record<string, McpTool> {
  return {
    report_status: {
      description:
        'Tell the user in a few words what you are working on now. VibeTree already knows whether you are running, waiting or finished.',
      inputSchema: {
        type: 'object',
        properties: { headline: string('For example "Writing tests for the login form"') },
        required: ['headline']
      },
      call: async (input) => {
        setHeadline(required(input, 'headline'));
        return 'Shown to the user.';
      }
    },
    request_review: {
      description:
        'Put finished work on the list of things the user should review, such as a pull request you opened or changes in this worktree. Calling it again for the same work updates the entry.',
      inputSchema: {
        type: 'object',
        properties: {
          title: string('What the change does, in one line'),
          summary: string('What to check, and anything you could not verify'),
          url: string('The pull request or preview, when there is one')
        },
        required: ['title']
      },
      call: async (input) => {
        await add({
          kind: 'review',
          title: required(input, 'title'),
          summary: text(input.summary),
          url: webUrl(input.url)
        });
        return 'Added to the list of things to review.';
      }
    },
    draft_message: {
      description:
        'Leave a message for the user to send, such as a reply to a reviewer or an update for the team. It is not sent: the user reads it and sends it.',
      inputSchema: {
        type: 'object',
        properties: {
          to: string('The person or channel it is for'),
          channel: string('Where it should be sent, such as Slack or email'),
          body: string('The message, ready to send')
        },
        required: ['to', 'body']
      },
      call: async (input) => {
        await add({
          kind: 'message',
          to: required(input, 'to'),
          channel: text(input.channel),
          body: required(input, 'body')
        });
        return 'Saved as a draft for the user. It has not been sent.';
      }
    }
  };
}
