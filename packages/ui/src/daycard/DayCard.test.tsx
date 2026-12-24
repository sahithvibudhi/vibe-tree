import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { TaskGroup } from '@vibetree/core';
import type { TaskView } from '../tasks/describe';
import { DayCard } from './DayCard';
import { finishedToday } from './finishedToday';
import { artworkUrl } from './image';

const NOON = new Date(2026, 5, 10, 12).getTime();
const HOUR = 3_600_000;

const view = (group: TaskGroup, doneAt?: number) => ({ group, task: { doneAt } }) as TaskView;

describe('finishedToday', () => {
  const done = [view('done', NOON - HOUR), view('done', NOON - 13 * HOUR)];

  it('counts from midnight, and ignores tasks saved for later', () => {
    expect(finishedToday([...done, view('later')], NOON)).toBe(1);
  });

  it.each(['needs-you', 'working'] as const)('waits while a task is %s', (group) => {
    expect(finishedToday([...done, view(group)], NOON)).toBe(0);
  });
});

describe('DayCard', () => {
  it('counts every task, even when the tree is full', () => {
    const { container } = render(<DayCard finished={31} />);
    expect(screen.getByRole('img', { name: '31 tasks finished today' })).toBeInTheDocument();
    expect(container.querySelectorAll('.tree-fruit')).toHaveLength(14);
  });

  it('makes a standalone image without the words', () => {
    render(<DayCard finished={1} />);
    const card = screen.getByRole('img', { name: '1 task finished today' });
    const source = decodeURIComponent(artworkUrl(card as unknown as SVGSVGElement));
    expect(source).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(source).toContain('width="1200"');
    expect(source).not.toContain('<text');
  });
});
