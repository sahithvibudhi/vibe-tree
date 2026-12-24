import React, { useEffect } from 'react';
import { iconButton } from '../controls/styles';

export interface SettingsPane<T extends string> {
  id: T;
  title: string;
  description: string;
  content: React.ReactNode;
}

export interface SettingsScreenProps<T extends string> {
  panes: ReadonlyArray<SettingsPane<T>>;
  selected: T;
  onSelect: (id: T) => void;
  onClose: () => void;
}

const TYPING = 'input, textarea, select';

/** Settings by section, with the section names on the left */
export function SettingsScreen<T extends string>({
  panes,
  selected,
  onSelect,
  onClose
}: SettingsScreenProps<T>) {
  const pane = panes.find(({ id }) => id === selected) ?? panes[0];

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const typing = event.target instanceof Element && event.target.matches(TYPING);
      if (event.key === 'Escape' && !event.defaultPrevented && !typing) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div className="flex h-full select-none bg-background">
      <nav aria-label="Settings" className="w-52 flex-none overflow-y-auto border-r bg-sidebar p-2">
        <h1 className="px-2.5 pb-3 pt-2 font-display text-lg font-semibold">Settings</h1>
        {panes.map(({ id, title }) => (
          <button
            key={id}
            type="button"
            aria-current={id === pane.id ? 'page' : undefined}
            onClick={() => onSelect(id)}
            className="block w-full rounded-md px-2.5 py-1.5 text-left text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring aria-[current]:bg-accent aria-[current]:font-semibold aria-[current]:text-foreground"
          >
            {title}
          </button>
        ))}
      </nav>
      <main className="relative min-w-0 flex-1 overflow-y-auto px-10 py-7">
        <button
          type="button"
          onClick={onClose}
          title="Close settings (Esc)"
          aria-label="Close settings"
          className={`${iconButton} absolute right-3 top-3`}
        >
          <svg
            aria-hidden="true"
            width={10}
            height={10}
            viewBox="0 0 10 10"
            stroke="currentColor"
            strokeWidth={1.6}
            strokeLinecap="round"
          >
            <path d="M1 1l8 8M9 1L1 9" />
          </svg>
        </button>
        <h2 className="font-display text-[22px] font-semibold leading-7">{pane.title}</h2>
        <p className="text-sm text-muted-foreground">{pane.description}</p>
        <div key={pane.id}>{pane.content}</div>
      </main>
    </div>
  );
}
