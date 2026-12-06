// A mocked backend at the HTTP adapter (G6-C7), so a request goes through the axios interceptors (offline banner,
// session expiry) the way a real one does. apiMock.ts spies on apiClient.post instead, which skips them.
// Handlers return the response body, or throw answer(status, body) / offlineAnswer().
import { AxiosError, type AxiosAdapter, type AxiosInstance, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';

import { apiClient } from '../api/client';

export type AdapterHandler = (body: Record<string, unknown>) => unknown;

class Answer {
  constructor(readonly status: number | null, readonly data: unknown = {}) {}
}

/** An HTTP answer with this status (and body). */
export const answer = (status: number, data: unknown = {}): Answer => new Answer(status, data);
/** No answer at all: a network error. */
export const offlineAnswer = (): Answer => new Answer(null);

/** The command path of a request: 'athletes/getAthletes' (apiClient) or 'identity/signIn' (a RestServiceBase). */
function commandPath(config: InternalAxiosRequestConfig): string {
  const full = `${config.baseURL ?? ''}/${config.url ?? ''}`.replace(/\/+/g, '/');
  const match = full.match(/api\/v1\/(.+)$/);
  return (match ? match[1] : full).replace(/^\/+/, '');
}

/**
 * Answers the instance's requests from `handlers` by command path. Returns the paths called, in order, and the
 * function that puts the instance's adapter back. An unhandled path fails the request with a test error.
 */
export function mockAdapter(handlers: Record<string, AdapterHandler>, instance: AxiosInstance = apiClient) {
  const calls: string[] = [];
  const previous = instance.defaults.adapter;
  const adapter: AxiosAdapter = async (config) => {
    const path = commandPath(config);
    calls.push(path);
    const handler = handlers[path];
    if (!handler) throw new Error(`No mocked handler for ${path}`);
    const body = typeof config.data === 'string' && config.data ? JSON.parse(config.data) as Record<string, unknown> : {};
    let result: unknown;
    try {
      result = await handler(body);
    } catch (thrown) {
      if (!(thrown instanceof Answer)) throw thrown;
      result = thrown;
    }
    if (result instanceof Answer) {
      if (result.status === null) throw new AxiosError('Network Error', 'ERR_NETWORK', config, {});
      const response = { status: result.status, statusText: String(result.status), data: result.data, headers: {}, config } as AxiosResponse;
      if (result.status >= 200 && result.status < 300) return response;
      throw new AxiosError(`Request failed with status code ${result.status}`, result.status >= 500 ? 'ERR_BAD_RESPONSE' : 'ERR_BAD_REQUEST', config, {}, response);
    }
    return { status: 200, statusText: 'OK', data: result, headers: {}, config } as AxiosResponse;
  };
  instance.defaults.adapter = adapter;
  return {
    calls,
    restore: () => {
      instance.defaults.adapter = previous;
    },
  };
}
