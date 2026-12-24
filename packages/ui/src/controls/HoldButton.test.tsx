import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HOLD_MS, HoldButton } from './HoldButton';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

function show() {
  const onHold = vi.fn();
  const view = render(<HoldButton onHold={onHold}>Hold to remove</HoldButton>);
  return { onHold, button: screen.getByRole('button'), ...view };
}

describe('HoldButton', () => {
  it('acts once after being held', () => {
    const { onHold, button } = show();
    fireEvent.pointerDown(button, { button: 0 });
    wait(HOLD_MS - 1);
    expect(onHold).not.toHaveBeenCalled();
    wait(1);
    fireEvent.pointerUp(button);
    fireEvent.click(button, { detail: 1 });
    expect(onHold).toHaveBeenCalledTimes(1);
  });

  it('does nothing when let go early or unmounted', () => {
    const { onHold, button, unmount } = show();
    fireEvent.pointerDown(button, { button: 0 });
    fireEvent.pointerUp(button);
    fireEvent.click(button, { detail: 1 });
    wait(HOLD_MS);
    fireEvent.pointerDown(button, { button: 0 });
    unmount();
    wait(HOLD_MS);
    expect(onHold).not.toHaveBeenCalled();
  });

  it('can be held with the keyboard', () => {
    const { onHold, button } = show();
    fireEvent.keyDown(button, { key: 'Enter' });
    fireEvent.keyDown(button, { key: 'Enter', repeat: true });
    wait(HOLD_MS);
    expect(onHold).toHaveBeenCalledTimes(1);
  });

  it('works for a screen reader, which cannot hold', () => {
    const { onHold, button } = show();
    fireEvent.click(button, { detail: 0 });
    expect(onHold).toHaveBeenCalledTimes(1);
  });
});
