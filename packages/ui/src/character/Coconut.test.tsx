import { fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Coconut } from './Coconut';
import { pauseMotionInBackground } from './pauseMotion';

describe('Coconut', () => {
  const eyesAfterPointerMoves = (mood: 'idle' | 'working') => {
    const { container } = render(<Coconut mood={mood} size={64} />);
    fireEvent(window, new MouseEvent('pointermove', { clientX: 500, clientY: 0 }));
    return container.querySelector('svg')!.style.getPropertyValue('--gaze-x');
  };

  it('looks at the cursor when it is not busy', () => {
    expect(eyesAfterPointerMoves('idle')).toBe('3px');
    expect(eyesAfterPointerMoves('working')).toBe('');
  });
});

describe('pauseMotionInBackground', () => {
  afterEach(() => vi.restoreAllMocks());

  it('follows the window focus until stopped', () => {
    const focus = vi.spyOn(document, 'hasFocus').mockReturnValue(true);
    const paused = () => document.documentElement.classList.contains('motion-paused');
    const stop = pauseMotionInBackground();
    expect(paused()).toBe(false);

    focus.mockReturnValue(false);
    fireEvent.blur(window);
    expect(paused()).toBe(true);

    focus.mockReturnValue(true);
    fireEvent.focus(window);
    expect(paused()).toBe(false);

    stop();
    focus.mockReturnValue(false);
    fireEvent.blur(window);
    expect(paused()).toBe(false);
  });
});
