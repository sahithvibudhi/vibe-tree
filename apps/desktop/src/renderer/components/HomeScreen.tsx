import { useEffect, useState } from 'react';
import type { KnownAgent } from '@vibetree/core';
import { Button } from './ui/button';

interface HomeScreenProps {
  onOpenWorktrees: () => void;
}

export function HomeScreen({ onOpenWorktrees }: HomeScreenProps) {
  const [agents, setAgents] = useState<KnownAgent[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    window.electronAPI.agents
      .detect()
      .catch(() => [])
      .then((detected) => {
        if (!cancelled) setAgents(detected);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const found = agents?.some((agent) => agent.installed);

  return (
    <main className="h-full overflow-y-auto flex px-8 py-10" data-testid="home-screen">
      <div className="m-auto w-full max-w-2xl">
        <h2 className="font-display text-5xl leading-none">Your agents</h2>
        <p className="mt-4 max-w-lg text-base text-muted-foreground">
          {agents === null
            ? 'Looking for agents on this computer.'
            : found
              ? 'Soon the installed ones will report here when they need you. Until then, run them in Worktrees as usual.'
              : 'None of these are on this computer yet. Install one, then run it in Worktrees.'}
        </p>

        <ul className="mt-8 border-b">
          {agents?.map((agent) => (
            <li key={agent.command} className="flex items-center gap-4 border-t py-4">
              <span className="flex-1 min-w-0">
                <span className="block text-base font-semibold">{agent.name}</span>
                <code className="text-sm text-muted-foreground">{agent.command}</code>
              </span>
              <span
                className={`text-sm ${agent.installed ? 'text-working' : 'text-muted-foreground'}`}
              >
                {agent.installed ? 'Installed' : 'Not found'}
              </span>
            </li>
          ))}
        </ul>

        <Button size="lg" className="mt-8" onClick={onOpenWorktrees}>
          Open Worktrees
        </Button>
      </div>
    </main>
  );
}
