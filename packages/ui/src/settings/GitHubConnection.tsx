import React from 'react';
import type { GitHubAccount, GitHubStatus } from '@vibetree/core';
import { plainButton } from '../controls/styles';
import { ConnectionStatus, type ConnectionTone } from './ConnectionStatus';
import { SettingGroup, SettingRow } from './SettingRow';

const CLI_URL = 'https://cli.github.com';

export interface GitHubConnectionProps {
  /** Null until the first check is done */
  status: GitHubStatus | null;
  checking: boolean;
  /** Why the last check failed */
  error?: string | null;
  onCheck: () => void;
  onSignIn: (host?: string) => void;
  openUrl: (url: string) => void;
  /** The sign-in in progress, shown below the accounts */
  children?: React.ReactNode;
}

interface Row {
  label: string;
  detail: string;
  tone: ConnectionTone;
  status: string;
  action: string;
  onAction: () => void;
}

const ACCOUNT_STATES: Record<
  GitHubAccount['state'],
  { tone: ConnectionTone; status: string; detail: string }
> = {
  'signed-in': { tone: 'on', status: 'Signed in', detail: 'through the GitHub CLI' },
  rejected: { tone: 'problem', status: 'Sign-in expired', detail: 'did not accept the sign-in' },
  unreachable: { tone: 'problem', status: 'Not reached', detail: 'did not answer' }
};

function rows({
  status,
  error,
  onCheck,
  onSignIn,
  openUrl
}: Pick<GitHubConnectionProps, 'status' | 'error' | 'onCheck' | 'onSignIn' | 'openUrl'>): Row[] {
  const cli = 'GitHub CLI';
  const recheck = { action: 'Check again', onAction: onCheck };
  if (!status) {
    return error
      ? [{ label: cli, detail: error, tone: 'problem', status: 'Not checked', ...recheck }]
      : [
          {
            label: cli,
            detail: 'Asking who is signed in',
            tone: 'off',
            status: 'Checking',
            ...recheck
          }
        ];
  }
  if (status.cli === 'missing') {
    return [
      {
        label: cli,
        detail: 'Not found on this computer',
        tone: 'off',
        status: 'Not installed',
        action: 'Install',
        onAction: () => openUrl(CLI_URL)
      }
    ];
  }
  if (status.cli === 'outdated') {
    return [
      {
        label: cli,
        detail: 'VibeTree needs version 2.81 or later to see who is signed in',
        tone: 'problem',
        status: 'Too old',
        action: 'Update',
        onAction: () => openUrl(CLI_URL)
      }
    ];
  }
  if (status.accounts.length === 0) {
    return [
      {
        label: cli,
        detail: 'Agents cannot use it to open pull requests yet',
        tone: 'off',
        status: 'Not signed in',
        action: 'Sign in',
        onAction: () => onSignIn()
      }
    ];
  }
  return status.accounts.map(({ host, login, state }) => {
    const { detail, ...view } = ACCOUNT_STATES[state];
    return {
      label: login ?? host,
      detail: state === 'signed-in' ? `${host}, ${detail}` : `${host} ${detail}`,
      ...view,
      ...(state === 'rejected'
        ? { action: 'Sign in again', onAction: () => onSignIn(host) }
        : recheck)
    };
  });
}

/** Whether agents can open pull requests with the GitHub CLI, and as whom */
export const GitHubConnection: React.FC<GitHubConnectionProps> = ({
  checking,
  children,
  ...props
}) => (
  <SettingGroup
    title="GitHub"
    note="Agents can use this sign-in to open pull requests. VibeTree does not store your password or token."
  >
    {rows(props).map(({ label, detail, tone, status, action, onAction }) => (
      <SettingRow key={`${label} ${detail}`} label={label} detail={detail}>
        <ConnectionStatus tone={tone}>{status}</ConnectionStatus>
        <button
          type="button"
          disabled={checking || !!children}
          onClick={onAction}
          className={`${plainButton} min-w-[92px]`}
        >
          {action}
        </button>
      </SettingRow>
    ))}
    {children}
  </SettingGroup>
);
