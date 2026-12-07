import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  announceServerError, clearServerError, onReconnect, PROBE_DELAYS_MS, reportNetworkError, reportReachable, resetConnection, retryConnection, setConnectionProbe,
  useConnectionStore, watchConnection,
} from './ConnectionStore';

// G6-C7: offline is the browser's own state, or a call that got no answer. The browser fires no `online` event when
// only the server was away, so a probe asks again until any answer comes; then the stores' retries run.

const state = () => useConnectionStore.getState();
let stop: () => void;

function setOnLine(value: boolean) {
  Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => value });
}

beforeEach(() => {
  setOnLine(true);
  resetConnection();
  stop = watchConnection();
});
afterEach(() => {
  stop();
  resetConnection();
  vi.useRealTimers();
});

describe('the browser', () => {
  it('`offline` → offline; `online` → back, and the reconnect listeners run', () => {
    const listener = vi.fn();
    onReconnect(listener);
    window.dispatchEvent(new Event('offline'));
    expect(state()).toEqual({ offline: true, reason: 'browser', serverError: null });
    window.dispatchEvent(new Event('online'));
    expect(state()).toEqual({ offline: false, reason: null, serverError: null });
    expect(listener).toHaveBeenCalledWith('browser');
  });

  it('starts offline when navigator.onLine is false', () => {
    stop();
    setOnLine(false);
    stop = watchConnection();
    expect(state().offline).toBe(true);
  });

  it('an answer from the server does not end the browser\'s offline state (only `online` does)', () => {
    window.dispatchEvent(new Event('offline'));
    reportReachable();
    expect(state().offline).toBe(true);
  });

  it('`online` while online runs nothing', () => {
    const listener = vi.fn();
    onReconnect(listener);
    window.dispatchEvent(new Event('online'));
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('the server can\'t be reached (no answer while the browser is online)', () => {
  it('→ offline (network) until any call answers; then the listeners run once', () => {
    const listener = vi.fn();
    onReconnect(listener);
    reportNetworkError();
    reportNetworkError();
    expect(state()).toEqual({ offline: true, reason: 'network', serverError: null });
    reportReachable();
    expect(state()).toEqual({ offline: false, reason: null, serverError: null });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith('server');
  });

  it('a probe asks again, backing off, until the server answers', async () => {
    vi.useFakeTimers();
    let up = false;
    const probe = vi.fn(() => (up ? Promise.resolve('any answer') : Promise.reject(new TypeError('Failed to fetch'))));
    setConnectionProbe(probe);
    const listener = vi.fn();
    onReconnect(listener);

    reportNetworkError();
    await vi.advanceTimersByTimeAsync(PROBE_DELAYS_MS[0]);
    expect(probe).toHaveBeenCalledTimes(1);
    expect(state().offline).toBe(true);
    await vi.advanceTimersByTimeAsync(PROBE_DELAYS_MS[1] - 1);
    expect(probe).toHaveBeenCalledTimes(1);
    up = true;
    await vi.advanceTimersByTimeAsync(1);
    expect(probe).toHaveBeenCalledTimes(2);
    expect(state().offline).toBe(false);
    expect(listener).toHaveBeenCalledWith('server');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(probe).toHaveBeenCalledTimes(2);
  });

  it('a network error while the browser is offline stays the browser\'s state (no probe)', async () => {
    vi.useFakeTimers();
    const probe = vi.fn(() => Promise.resolve());
    setConnectionProbe(probe);
    setOnLine(false);
    reportNetworkError();
    expect(state()).toEqual({ offline: true, reason: 'browser', serverError: null });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(probe).not.toHaveBeenCalled();
  });

  it('one listener failing doesn\'t stop the others', () => {
    const second = vi.fn();
    onReconnect(() => { throw new Error('boom'); });
    onReconnect(second);
    reportNetworkError();
    reportReachable();
    expect(second).toHaveBeenCalled();
  });
});

describe('Retry on the offline strip', () => {
  it('asks the server now; an answer ends the offline state, no answer keeps probing', async () => {
    vi.useFakeTimers();
    let up = false;
    setConnectionProbe(() => (up ? Promise.resolve() : Promise.reject(new Error('down'))));
    reportNetworkError();
    retryConnection();
    await vi.advanceTimersByTimeAsync(0);
    expect(state().offline).toBe(true);
    up = true;
    retryConnection();
    await vi.advanceTimersByTimeAsync(0);
    expect(state()).toEqual({ offline: false, reason: null, serverError: null });
  });

  it('does nothing while the browser says it is offline', async () => {
    const probe = vi.fn(() => Promise.resolve());
    setConnectionProbe(probe);
    setOnLine(false);
    window.dispatchEvent(new Event('offline'));
    retryConnection();
    expect(probe).not.toHaveBeenCalled();
  });
});

describe('the server-error line of the strip', () => {
  const notice = { source: 'standings', lead: 'Couldn’t refresh the standings.', rest: 'These are the last ones we had.' };

  it('is kept until its own page takes it back; another page can\'t clear it', () => {
    announceServerError(notice);
    expect(state().serverError).toEqual(notice);
    clearServerError('scorecard');
    expect(state().serverError).toEqual(notice);
    clearServerError('standings');
    expect(state().serverError).toBeNull();
  });

  it('is not cleared by the connection coming back (the page recovers on its own retry)', () => {
    announceServerError(notice);
    reportNetworkError();
    reportReachable();
    expect(state().offline).toBe(false);
    expect(state().serverError).toEqual(notice);
  });
});
