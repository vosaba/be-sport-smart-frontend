import axios, { type AxiosInstance } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { answer, mockAdapter, offlineAnswer } from '../test/apiAdapter';

import { attachApiInterceptors, isSignInCall, setApiSessionHooks } from './RestService';

// G6-C7: the response interceptor every axios instance gets. It reports a network error (offline banner), any
// answer (banner hides), and a 401 on a call sent and answered while signed in (session-expired dialog), never for the
// sign-in calls or for guests. The call still rejects, so every caller keeps its own handling.

const BASE = 'http://api.test/api/v1/';

let signedIn = true;
const hooks = {
  isSignedIn: vi.fn(() => signedIn),
  onSessionExpired: vi.fn(),
  onNetworkError: vi.fn(),
  onReachable: vi.fn(),
};

/** Like src/api/client.ts (commands under /api/v1/). */
const commands = (): AxiosInstance => attachApiInterceptors(axios.create({ baseURL: BASE, withCredentials: true }));
/** Like a RestServiceBase (IdentityService: baseURL …/identity, url 'signIn'). */
const identityService = (): AxiosInstance => attachApiInterceptors(axios.create({ baseURL: `${BASE}identity` }));

let unwire: () => void;
beforeEach(() => {
  signedIn = true;
  Object.values(hooks).forEach((h) => h.mockClear());
  unwire = setApiSessionHooks(hooks);
});
afterEach(() => unwire());

describe('session expired: a 401 while signed in', () => {
  it('on any call made and answered while signed in → onSessionExpired, and the call still rejects with the 401', async () => {
    const client = commands();
    mockAdapter({ 'athletes/getAthletes': () => { throw answer(401); } }, client);
    await expect(client.post('athletes/getAthletes', {})).rejects.toMatchObject({ response: { status: 401 } });
    expect(hooks.onSessionExpired).toHaveBeenCalledTimes(1);
  });

  it('not for the sign-in call itself (a wrong password is a 401 too), through apiClient or IdentityService', async () => {
    const client = commands();
    mockAdapter({ 'identity/signIn': () => { throw answer(401); } }, client);
    await expect(client.post('identity/signIn', {})).rejects.toBeTruthy();
    const service = identityService();
    mockAdapter({ 'identity/signIn': () => { throw answer(401); } }, service);
    await expect(service.post('signIn', {})).rejects.toBeTruthy();
    expect(hooks.onSessionExpired).not.toHaveBeenCalled();
  });

  it.each(['identity/signIn', 'identity/signUp', 'identity/signOut', 'identity/signInOAuth', 'identity/requestPasswordReset', 'identity/resetPassword'])(
    '%s is a sign-in call', (path) => {
      expect(isSignInCall({ baseURL: BASE, url: path } as never)).toBe(true);
    },
  );

  it('the shared link\'s read (G6-C6) is anonymous: even a 401 on it never signs a parent out', async () => {
    expect(isSignInCall({ baseURL: BASE, url: 'athletes/getSharedAthlete' } as never)).toBe(true);
    const client = commands();
    mockAdapter({ 'athletes/getSharedAthlete': () => { throw answer(401); } }, client);
    await expect(client.post('athletes/getSharedAthlete', { code: 'x' })).rejects.toBeTruthy();
    expect(hooks.onSessionExpired).not.toHaveBeenCalled();
  });

  it.each(['identity/getUserInfo', 'identity/getAccount', 'identity/changePassword', 'athletes/getAthletes', 'identity/signInSomething'])(
    '%s is not', (path) => {
      expect(isSignInCall({ baseURL: BASE, url: path } as never)).toBe(false);
    },
  );

  it('not for guests: a call sent while signed out', async () => {
    signedIn = false;
    const client = commands();
    mockAdapter({ 'core/evaluateComputations': () => { throw answer(401); } }, client);
    await expect(client.post('core/evaluateComputations', {})).rejects.toBeTruthy();
    expect(hooks.onSessionExpired).not.toHaveBeenCalled();
  });

  it('not when the app signed out while the call was out (it is already signed out)', async () => {
    const client = commands();
    mockAdapter({ 'athletes/getAthletes': () => { signedIn = false; throw answer(401); } }, client);
    await expect(client.post('athletes/getAthletes', {})).rejects.toBeTruthy();
    expect(hooks.onSessionExpired).not.toHaveBeenCalled();
  });

  it('not for a 403 (an account that may not do this) or a 500', async () => {
    const client = commands();
    mockAdapter({
      'athletes/getAthletes': () => { throw answer(403); },
      'athletes/evaluateAthlete': () => { throw answer(500); },
    }, client);
    await expect(client.post('athletes/getAthletes', {})).rejects.toBeTruthy();
    await expect(client.post('athletes/evaluateAthlete', {})).rejects.toBeTruthy();
    expect(hooks.onSessionExpired).not.toHaveBeenCalled();
  });
});

describe('offline', () => {
  it('a call with no answer reports a network error; a cancelled call does not', async () => {
    const client = commands();
    mockAdapter({ 'athletes/getAthletes': () => { throw offlineAnswer(); } }, client);
    await expect(client.post('athletes/getAthletes', {})).rejects.toMatchObject({ code: 'ERR_NETWORK' });
    expect(hooks.onNetworkError).toHaveBeenCalledTimes(1);
    expect(hooks.onReachable).not.toHaveBeenCalled();

    const controller = new AbortController();
    controller.abort();
    await expect(client.post('athletes/getAthletes', {}, { signal: controller.signal })).rejects.toBeTruthy();
    expect(hooks.onNetworkError).toHaveBeenCalledTimes(1);
  });

  it('any answer, success or error, says the server is reachable', async () => {
    const client = commands();
    mockAdapter({ 'athletes/getAthletes': () => ({ athletes: [] }), 'athletes/evaluateAthlete': () => { throw answer(500); } }, client);
    await client.post('athletes/getAthletes', {});
    await client.post('athletes/evaluateAthlete', {}).catch(() => undefined);
    expect(hooks.onReachable).toHaveBeenCalledTimes(2);
    expect(hooks.onNetworkError).not.toHaveBeenCalled();
  });

  it('without hooks (before the app wires them) nothing breaks', async () => {
    unwire();
    const client = commands();
    mockAdapter({ 'athletes/getAthletes': () => { throw answer(401); } }, client);
    await expect(client.post('athletes/getAthletes', {})).rejects.toBeTruthy();
  });
});
