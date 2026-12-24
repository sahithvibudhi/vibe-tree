import { act, renderHook } from '@testing-library/react';
import { beforeEach, expect, it } from 'vitest';
import { useStoredSet } from './useStoredSet';

const KEY = 'names';

beforeEach(() => localStorage.clear());

it('adds and removes a name, and remembers the rest', () => {
  const { result } = renderHook(() => useStoredSet(KEY));
  act(() => result.current[1]('web'));
  act(() => result.current[1]('api'));
  act(() => result.current[1]('web'));
  expect([...result.current[0]]).toEqual(['api']);

  const reopened = renderHook(() => useStoredSet(KEY));
  expect([...reopened.result.current[0]]).toEqual(['api']);
});

it.each(['not json', '{"web":true}', 'null'])('starts empty when %s is stored', (stored) => {
  localStorage.setItem(KEY, stored);
  const { result } = renderHook(() => useStoredSet(KEY));
  expect(result.current[0].size).toBe(0);
});
