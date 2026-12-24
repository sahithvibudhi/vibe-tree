import { render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Tabs, TabsList, TabsTrigger } from './Tabs';
import { TabStrip } from './TabStrip';

const scrolledTo: (string | null)[] = [];
Element.prototype.scrollIntoView = vi.fn(function (this: Element) {
  scrolledTo.push(this.textContent);
});

afterEach(() => {
  scrolledTo.length = 0;
});

function Strip({ active, names = ['web', 'api'] }: { active: string | null; names?: string[] }) {
  return (
    <Tabs value={active ?? ''}>
      <TabStrip active={active}>
        <TabsList>
          {names.map((name) => (
            <TabsTrigger key={name} value={name}>
              {name}
            </TabsTrigger>
          ))}
        </TabsList>
      </TabStrip>
    </Tabs>
  );
}

it('brings the open tab into view only when it changes', () => {
  const { rerender } = render(<Strip active="web" />);
  rerender(<Strip active="web" />);
  expect(scrolledTo).toEqual(['web']);

  rerender(<Strip active="docs" names={['web', 'api', 'docs']} />);
  expect(scrolledTo).toEqual(['web', 'docs']);
});

it('stays put when no tab is in front', () => {
  render(<Strip active={null} />);
  expect(scrolledTo).toEqual([]);
});
