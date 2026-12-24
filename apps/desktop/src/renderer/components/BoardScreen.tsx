import type { AgentState } from '@vibetree/core';
import { useProjects } from '../contexts/ProjectContext';
import { useAgentStates } from '../hooks/useAgentStates';
import { Button } from './ui/button';

const COLUMNS: { state: AgentState; title: string; dot: string }[] = [
  { state: 'idle', title: 'Idle', dot: 'bg-muted-foreground/40' },
  { state: 'working', title: 'Working', dot: 'bg-working' },
  { state: 'needs-input', title: 'Needs you', dot: 'bg-attention' },
  { state: 'done', title: 'Done', dot: 'bg-foreground' }
];

interface BoardScreenProps {
  onOpenWorktree: (projectId: string, worktreePath: string) => void;
  onOpenWorktrees: () => void;
}

export function BoardScreen({ onOpenWorktree, onOpenWorktrees }: BoardScreenProps) {
  const { projects } = useProjects();
  const agentStates = useAgentStates();

  const cards = projects.flatMap((project) =>
    project.worktrees.map((worktree) => ({
      projectId: project.id,
      projectName: project.name,
      path: worktree.path,
      branch: worktree.branch?.replace('refs/heads/', '') ?? worktree.head.slice(0, 8),
      state: agentStates[worktree.path] ?? 'idle'
    }))
  );

  if (cards.length === 0) {
    return (
      <main className="h-full flex px-8" data-testid="board-screen">
        <div className="m-auto w-full max-w-2xl">
          <h2 className="font-display text-5xl leading-none">Nothing on the board yet</h2>
          <p className="mt-4 text-base text-muted-foreground">
            Open a project and its worktrees appear here, sorted by what their agents are doing.
          </p>
          <Button size="lg" className="mt-8" onClick={onOpenWorktrees}>
            Open Worktrees
          </Button>
        </div>
      </main>
    );
  }

  return (
    <main
      className="h-full overflow-y-auto grid grid-cols-4 divide-x px-3 py-7"
      data-testid="board-screen"
    >
      {COLUMNS.map(({ state, title, dot }) => {
        const columnCards = cards.filter((card) => card.state === state);
        return (
          <section key={state} aria-label={title} className="min-w-0 px-3">
            <h2 className="mb-4 flex items-center gap-2 text-base font-semibold">
              <span aria-hidden="true" className={`h-2 w-2 rounded-full ${dot}`} />
              {title}
              <span className="font-normal text-muted-foreground">{columnCards.length}</span>
            </h2>
            <ul className="space-y-2.5">
              {columnCards.map((card) => (
                <li key={card.path}>
                  <button
                    type="button"
                    onClick={() => onOpenWorktree(card.projectId, card.path)}
                    className="w-full rounded-xl border p-4 text-left transition-colors hover:bg-accent"
                  >
                    <span className="block text-base font-semibold break-words">{card.branch}</span>
                    <span className="block text-sm text-muted-foreground break-words">
                      {card.projectName}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </main>
  );
}
