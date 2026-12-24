export type Screen = 'home' | 'board' | 'worktrees';

const SCREENS: { id: Screen; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'board', label: 'Board' },
  { id: 'worktrees', label: 'Worktrees' }
];

interface ScreenNavProps {
  screen: Screen;
  onScreenChange: (screen: Screen) => void;
}

export function ScreenNav({ screen, onScreenChange }: ScreenNavProps) {
  return (
    <nav aria-label="Screens" className="flex items-center h-full gap-1 pr-2">
      {SCREENS.map(({ id, label }) => (
        <button
          key={id}
          type="button"
          onClick={() => onScreenChange(id)}
          aria-current={id === screen ? 'page' : undefined}
          className={`h-full px-2 border-b-2 text-xs transition-colors ${
            id === screen
              ? 'border-foreground font-semibold text-foreground'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          {label}
        </button>
      ))}
    </nav>
  );
}
