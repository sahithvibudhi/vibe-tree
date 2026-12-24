import { useEffect, useRef } from 'react';
import { escapeShellPath, type Theme } from '@vibetree/core';
import { plainButton, Terminal, type TerminalProps } from '@vibetree/ui';
import { backend } from '../../services/backend';

const TERMINAL_ID = 'github-sign-in';

interface SignInTerminalProps {
  /** Host to sign in to. The CLI asks when it is missing */
  host?: string;
  theme: Theme;
  /** The CLI is done, whether or not it worked */
  onFinished: () => void;
  onClose: () => void;
}

/** Runs the GitHub CLI's own sign-in, which asks its questions in a terminal */
export function SignInTerminal({ host, theme, onFinished, onClose }: SignInTerminalProps) {
  const processId = useRef<string | null>(null);
  const stop = useRef<() => void>(() => {});

  useEffect(() => () => stop.current(), []);

  const start: TerminalProps['onReady'] = async (terminal) => {
    const cleanups: (() => void)[] = [];
    let stopped = false;
    stop.current = () => {
      stopped = true;
      cleanups.forEach((cleanup) => cleanup());
      if (processId.current) void backend.shell.terminate(processId.current);
      processId.current = null;
    };

    const { homeDir } = await window.electronAPI.app.getInfo();
    const { cols, rows } = terminal;
    const shell = await backend.shell.start(homeDir, cols, rows, true, TERMINAL_ID);
    if (!shell.processId) {
      terminal.writeln(shell.error ?? 'Could not start a terminal');
      return;
    }
    if (stopped) {
      void backend.shell.terminate(shell.processId);
      return;
    }
    processId.current = shell.processId;

    cleanups.push(
      backend.shell.onOutput(shell.processId, (data) => terminal.write(data)),
      backend.shell.onExit(shell.processId, () => {
        processId.current = null;
        onFinished();
      })
    );
    const target = host ? ` --hostname ${escapeShellPath(host)}` : '';
    await backend.shell.write(shell.processId, `gh auth login${target}; exit\r`);
  };

  return (
    <div className="p-3">
      <div className="h-64 overflow-hidden rounded-md border">
        <Terminal
          id={TERMINAL_ID}
          config={{ theme, fontSize: 12 }}
          onReady={start}
          onData={(data) => {
            if (processId.current) void backend.shell.write(processId.current, data);
          }}
          onResize={(cols, rows) => {
            if (processId.current) void backend.shell.resize(processId.current, cols, rows);
          }}
        />
      </div>
      <div className="mt-3 flex items-center gap-3">
        <p className="flex-1 text-xs text-muted-foreground">
          Answer the questions above. GitHub opens in your browser to finish.
        </p>
        <button type="button" onClick={onClose} className={plainButton}>
          Close
        </button>
      </div>
    </div>
  );
}
