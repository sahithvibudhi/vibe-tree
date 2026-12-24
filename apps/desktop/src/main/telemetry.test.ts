import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UsageReport } from '@vibetree/core';
import { isDisabledByEnv, Telemetry, type TelemetryState } from './telemetry';

const report = (id: string, day: string): UsageReport => ({
  id,
  day,
  activeMinutes: 5,
  maxParallelTerminals: 1
});

function setup(initial: Partial<TelemetryState> = {}, available = true) {
  let state: TelemetryState = { consent: 'unset', installId: null, unsent: [], ...initial };
  const user = { active: true, terminals: 2 };
  const send = vi.fn(async (_installId: string, _report: UsageReport) => {});
  const sendOptOut = vi.fn(async (_installId: string) => {});
  const onChange = vi.fn();
  const telemetry = new Telemetry({
    store: {
      getSettings: () => ({ ...state }),
      updateSettings: (updates) => (state = { ...state, ...updates })
    },
    available,
    isActive: () => user.active,
    countTerminals: () => user.terminals,
    send,
    sendOptOut,
    onChange
  });
  return { telemetry, user, send, sendOptOut, onChange, state: () => state };
}

const agreed = { consent: 'granted', installId: 'install' } as const;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 0, 5, 10));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('Telemetry', () => {
  it.each(['unset', 'denied'] as const)(
    'records and sends nothing while consent is %s',
    async (consent) => {
      const { telemetry, send, state } = setup({ consent });
      telemetry.start();
      vi.advanceTimersByTime(10 * 60_000);
      await telemetry.stop();
      expect(send).not.toHaveBeenCalled();
      expect(state()).toEqual({ consent, installId: null, unsent: [] });
    }
  );

  it('sends nothing when unavailable, even with consent', async () => {
    const { telemetry, send } = setup({ ...agreed, unsent: [report('a', '2026-01-04')] }, false);
    telemetry.start();
    vi.advanceTimersByTime(60_000);
    await telemetry.stop();
    expect(send).not.toHaveBeenCalled();
  });

  it('counts active minutes and the most terminals, and sends them on quit', async () => {
    const { telemetry, user, send, state } = setup(agreed);
    telemetry.start();
    vi.advanceTimersByTime(2 * 60_000);
    user.terminals = 5;
    vi.advanceTimersByTime(60_000);
    user.terminals = 1;
    vi.advanceTimersByTime(60_000);
    user.active = false;
    vi.advanceTimersByTime(60 * 60_000);
    await telemetry.stop();

    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(
      'install',
      expect.objectContaining({ day: '2026-01-05', activeMinutes: 4, maxParallelTerminals: 5 })
    );
    expect(state().unsent).toEqual([]);
  });

  it('sends a finished day when the date changes, and keeps counting the new one', async () => {
    const { telemetry, send, state } = setup(agreed);
    vi.setSystemTime(new Date(2026, 0, 5, 23, 58, 30));
    telemetry.start();
    await vi.advanceTimersByTimeAsync(2 * 60_000);

    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][1].day).toBe('2026-01-05');
    expect(state().unsent.map(({ day }) => day)).toEqual(['2026-01-06']);
  });

  it('keeps a report that did not arrive and sends it unchanged next time', async () => {
    const { telemetry, send, state } = setup({ ...agreed, unsent: [report('a', '2026-01-04')] });
    send.mockRejectedValueOnce(new Error('offline'));
    await telemetry.stop();
    expect(state().unsent).toHaveLength(1);
    await telemetry.stop();
    expect(send.mock.calls[1]).toEqual(send.mock.calls[0]);
    expect(state().unsent).toEqual([]);
  });

  it('forgets the install ID and unsent usage on opting out', () => {
    const { telemetry, onChange, state } = setup({
      ...agreed,
      unsent: [report('a', '2026-01-04')]
    });
    expect(telemetry.setConsent(false)).toEqual({ available: true, consent: 'denied' });
    expect(state()).toEqual({ consent: 'denied', installId: null, unsent: [] });
    expect(onChange).toHaveBeenCalledWith({ available: true, consent: 'denied' });
  });

  it('reports opting out once, and only the opt-out', () => {
    const { telemetry, send, sendOptOut } = setup({
      ...agreed,
      unsent: [report('a', '2026-01-04')]
    });
    telemetry.setConsent(false);
    telemetry.setConsent(false);
    expect(sendOptOut.mock.calls).toEqual([['install']]);
    expect(send).not.toHaveBeenCalled();
  });

  it('opts out even when the last event cannot be sent', async () => {
    const { telemetry, sendOptOut, state } = setup(agreed);
    sendOptOut.mockRejectedValueOnce(new Error('offline'));
    telemetry.setConsent(false);
    await vi.runAllTimersAsync();
    expect(state()).toEqual({ consent: 'denied', installId: null, unsent: [] });
  });

  it('sends nothing when the user declines the first prompt', () => {
    const { telemetry, sendOptOut } = setup();
    telemetry.setConsent(false);
    expect(sendOptOut).not.toHaveBeenCalled();
  });

  it('does not report opting out when unavailable', () => {
    const { telemetry, sendOptOut } = setup(agreed, false);
    telemetry.setConsent(false);
    expect(sendOptOut).not.toHaveBeenCalled();
  });

  it('stops sending when the user opts out part way through', async () => {
    const { telemetry, send, state } = setup({
      ...agreed,
      unsent: [report('a', '2026-01-03'), report('b', '2026-01-04')]
    });
    send.mockImplementationOnce(async () => void telemetry.setConsent(false));
    await telemetry.stop();
    expect(send).toHaveBeenCalledTimes(1);
    expect(state().unsent).toEqual([]);
  });

  it('gives a new install ID after opting out and back in', () => {
    const { telemetry, state } = setup();
    telemetry.setConsent(true);
    const first = state().installId;
    expect(first).toMatch(/^[0-9a-f-]{36}$/);
    telemetry.setConsent(false);
    telemetry.setConsent(true);
    expect(state().installId).not.toBe(first);
  });
});

describe('isDisabledByEnv', () => {
  it.each([
    [{}, false],
    [{ VIBETREE_TELEMETRY: '0' }, true],
    [{ VIBETREE_TELEMETRY: 'False' }, true],
    [{ VIBETREE_TELEMETRY: '1' }, false],
    [{ DO_NOT_TRACK: '1' }, true],
    [{ DO_NOT_TRACK: '0' }, false],
    [{ DO_NOT_TRACK: '1', VIBETREE_TELEMETRY: '1' }, true],
    [{ CI: 'true' }, true]
  ])('%j gives %s', (env, disabled) => {
    expect(isDisabledByEnv(env)).toBe(disabled);
  });
});
