import { useEffect, useRef, type ReactNode } from 'react';

export interface TabStripProps {
  /** Value of the open tab, or null when none of them is in front */
  active: string | null;
  children: ReactNode;
}

/** Scrolls a row of tabs sideways when it is wider than its space, keeping the open tab in view */
export function TabStrip({ active, children }: TabStripProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (active === null) return;
    ref.current
      ?.querySelector('[data-state="active"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [active]);

  return (
    <div
      ref={ref}
      className="h-full min-w-0 overflow-x-auto overflow-y-hidden px-1 [scrollbar-width:none]"
      onWheel={(e) => e.currentTarget.scrollBy({ left: e.deltaY })}
    >
      {children}
    </div>
  );
}
