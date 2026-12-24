import { act, renderHook, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useLive } from './useLive';

function source() {
  let push: (value: string) => void = () => {};
  let finishLoad: (value: string) => void = () => {};
  const unsubscribe = vi.fn();
  return {
    live: {
      load: () => new Promise<string>((resolve) => (finishLoad = resolve)),
      subscribe: (callback: (value: string) => void) => {
        push = callback;
        return unsubscribe;
      }
    },
    push: (value: string) => act(() => push(value)),
    finishLoad: (value: string) => act(async () => finishLoad(value)),
    unsubscribe
  };
}

it('loads a value and follows its updates', async () => {
  const { live, push, finishLoad, unsubscribe } = source();
  const { result, unmount } = renderHook(() => useLive(live, 'initial'));
  expect(result.current).toBe('initial');
  await finishLoad('loaded');
  await waitFor(() => expect(result.current).toBe('loaded'));
  push('updated');
  expect(result.current).toBe('updated');
  unmount();
  expect(unsubscribe).toHaveBeenCalled();
});

it('ignores a first load that finishes after an update', async () => {
  const { live, push, finishLoad } = source();
  const { result } = renderHook(() => useLive(live, 'initial'));
  push('updated');
  await finishLoad('stale');
  expect(result.current).toBe('updated');
});
