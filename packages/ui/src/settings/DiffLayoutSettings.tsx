import React from 'react';
import type { ChangedFile, Theme } from '@vibetree/core';
import {
  resolveDiffLayout,
  useDiffLayoutPreference,
  type DiffLayoutPreference
} from '../components/changes/diffLayout';
import { FileDiff } from '../components/changes/FileDiff';
import { useContainerWidth } from '../components/changes/useContainerWidth';
import { card } from '../controls/styles';

const SAMPLE_FILE: ChangedFile = {
  path: 'src/cart.js',
  kind: 'modified',
  additions: 4,
  deletions: 4,
  binary: false
};

const SAMPLE_DIFF = `diff --git a/src/cart.js b/src/cart.js
--- a/src/cart.js
+++ b/src/cart.js
@@ -1,6 +1,6 @@
 export function total(items) {
-  let sum = 0;
-  for (const item of items)
-    sum += item.price;
-  return sum;
+  return items.reduce(
+    (sum, item) => sum + item.price,
+    0
+  );
 }
`;

type LineKind = 'same' | 'added' | 'removed';
type Line = [kind: LineKind, width: number];

const LINES: Record<LineKind, { row: string; bar: string }> = {
  same: { row: '', bar: 'bg-muted-foreground/35' },
  added: { row: 'bg-[hsl(var(--diff-added))]', bar: 'bg-working/60' },
  removed: { row: 'bg-[hsl(var(--diff-removed))]', bar: 'bg-destructive/55' }
};

const BEFORE: Line[] = [
  ['same', 60],
  ['removed', 80],
  ['removed', 50],
  ['same', 65]
];
const AFTER: Line[] = [
  ['same', 60],
  ['added', 65],
  ['added', 85],
  ['same', 65]
];
const STACKED: Line[] = [BEFORE[0], BEFORE[1], BEFORE[2], AFTER[1], AFTER[2], BEFORE[3]];

const Column: React.FC<{ lines: Line[] }> = ({ lines }) => (
  <span className="block flex-1 space-y-0.5 py-1.5">
    {lines.map(([kind, width], index) => (
      <span key={index} className={`block px-1.5 py-[3px] ${LINES[kind].row}`}>
        <span
          className={`block h-1 rounded-full ${LINES[kind].bar}`}
          style={{ width: `${width}%` }}
        />
      </span>
    ))}
  </span>
);

const sideBySide = (
  <span className="flex flex-[2] divide-x">
    <Column lines={BEFORE} />
    <Column lines={AFTER} />
  </span>
);
const stacked = <Column lines={STACKED} />;

const CHOICES: {
  value: DiffLayoutPreference;
  label: string;
  detail: string;
  picture: React.ReactNode;
}[] = [
  {
    value: 'auto',
    label: 'Automatic',
    detail: 'Side by side when there is room',
    picture: (
      <>
        {sideBySide}
        <span className="w-1 bg-border" />
        {stacked}
      </>
    )
  },
  {
    value: 'split',
    label: 'Side by side',
    detail: 'Before on the left, after on the right',
    picture: sideBySide
  },
  {
    value: 'unified',
    label: 'Stacked',
    detail: 'Removed lines above added lines',
    picture: stacked
  }
];

/** Picks how diffs are laid out, with a picture of each choice and a real diff to try it on */
export const DiffLayoutSettings: React.FC<{ theme: Theme }> = ({ theme }) => {
  const [preference, setPreference] = useDiffLayoutPreference();
  const [ref, width] = useContainerWidth<HTMLDivElement>();

  return (
    <div ref={ref}>
      <fieldset className="mt-6 max-w-3xl">
        <legend className="mb-2 text-sm font-semibold">Layout</legend>
        <div className="grid grid-cols-3 gap-3">
          {CHOICES.map(({ value, label, detail, picture }) => (
            <label
              key={value}
              className={`${card} cursor-pointer p-2.5 hover:border-muted-foreground has-[:checked]:border-ring has-[:checked]:ring-1 has-[:checked]:ring-ring has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring`}
            >
              <input
                type="radio"
                name="diff-layout"
                aria-label={label}
                checked={value === preference}
                onChange={() => setPreference(value)}
                className="sr-only"
              />
              <span
                aria-hidden="true"
                className="flex h-[88px] overflow-hidden rounded border bg-background"
              >
                {picture}
              </span>
              <span className="mt-2.5 block text-sm font-semibold">{label}</span>
              <span className="block text-xs text-muted-foreground">{detail}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <section aria-label="Preview" className="mt-6 max-w-3xl">
        <h3 className="mb-2 text-sm font-semibold">Preview</h3>
        <div className={card}>
          <p className="border-b px-3 py-2 font-mono text-xs">{SAMPLE_FILE.path}</p>
          <FileDiff
            file={SAMPLE_FILE}
            text={SAMPLE_DIFF}
            layout={resolveDiffLayout(preference, width)}
            theme={theme}
          />
        </div>
      </section>
    </div>
  );
};
