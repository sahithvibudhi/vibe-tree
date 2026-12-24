import { useCallback, useEffect, useState } from 'react';
import type { GitHubStatus, Theme } from '@vibetree/core';
import { GitHubConnection, useAction } from '@vibetree/ui';
import { backend } from '../../services/backend';
import { SignInTerminal } from './SignInTerminal';

const isSignedIn = ({ accounts }: GitHubStatus) =>
  accounts.length > 0 && accounts.every(({ state }) => state === 'signed-in');

export function GitHubSettings({ theme }: { theme: Theme }) {
  const [status, setStatus] = useState<GitHubStatus | null>(null);
  const [signIn, setSignIn] = useState<{ host?: string } | null>(null);
  const { busy, error, run } = useAction();

  const check = useCallback(
    () =>
      run(async () => {
        setStatus(null);
        setStatus(await backend.github.status());
      }),
    [run]
  );

  useEffect(() => {
    void check();
  }, [check]);

  const finishSignIn = () =>
    void run(async () => {
      const next = await backend.github.status();
      setStatus(next);
      // Otherwise the terminal stays, because it says what went wrong
      if (isSignedIn(next)) setSignIn(null);
    });

  return (
    <GitHubConnection
      status={status}
      checking={busy}
      error={error}
      onCheck={() => void check()}
      onSignIn={(host) => setSignIn({ host })}
      openUrl={(url) => void window.electronAPI.shell.openExternal(url)}
    >
      {signIn && (
        <SignInTerminal
          host={signIn.host}
          theme={theme}
          onFinished={finishSignIn}
          onClose={() => setSignIn(null)}
        />
      )}
    </GitHubConnection>
  );
}
