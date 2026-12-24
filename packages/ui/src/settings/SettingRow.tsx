import React from 'react';
import { card } from '../controls/styles';

interface SettingGroupProps {
  title: string;
  note?: React.ReactNode;
  children: React.ReactNode;
}

export const SettingGroup: React.FC<SettingGroupProps> = ({ title, note, children }) => (
  <section aria-label={title} className="mt-6 max-w-3xl">
    <h3 className="mb-2 text-sm font-semibold">{title}</h3>
    <div className={`${card} divide-y`}>{children}</div>
    {note && <p className="mt-2 text-xs text-muted-foreground">{note}</p>}
  </section>
);

interface SettingRowProps {
  label: string;
  detail?: React.ReactNode;
  /** Why the last change to this row failed */
  error?: string | null;
  children?: React.ReactNode;
}

/** One setting: what it is on the left, its control on the right */
export const SettingRow: React.FC<SettingRowProps> = ({ label, detail, error, children }) => (
  <div className="flex min-h-[60px] items-center gap-4 px-4 py-2.5">
    <div className="min-w-0 flex-1">
      <p className="text-sm font-semibold">{label}</p>
      {detail && <div className="mt-0.5 text-xs text-muted-foreground">{detail}</div>}
      {error && (
        <p role="alert" className="mt-0.5 break-words text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
    {children}
  </div>
);
