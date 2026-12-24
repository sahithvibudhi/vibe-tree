import React from 'react';

export interface SegmentedOption<T extends string> {
  value: T;
  label: React.ReactNode;
}

export interface SegmentedControlProps<T extends string> {
  options: ReadonlyArray<SegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  'aria-label': string;
  className?: string;
}

/** A row of equal choices, with a highlight that slides to the picked one */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  className = '',
  ...rest
}: SegmentedControlProps<T>) {
  const picked = options.findIndex((option) => option.value === value);

  return (
    <div
      role="group"
      aria-label={rest['aria-label']}
      className={`relative inline-grid h-7 auto-cols-fr grid-flow-col rounded-md bg-muted p-0.5 ${className}`}
    >
      {picked >= 0 && (
        <span
          aria-hidden="true"
          data-testid="segment-highlight"
          className="absolute inset-y-0.5 left-0.5 rounded bg-card shadow-sm transition-transform duration-300 ease-spring motion-reduce:transition-none"
          style={{
            width: `calc((100% - 4px) / ${options.length})`,
            transform: `translateX(${picked * 100}%)`
          }}
        />
      )}
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className="relative inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded px-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:text-foreground"
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
