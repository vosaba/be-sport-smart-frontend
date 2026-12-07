// A mocked backend for store and hook tests: answers the command routes the app posts to (apiClient.post), so the
// real adapters and the SaveError mapping run. Handlers return the response body, or throw httpError() /
// networkError(). An unhandled route fails the test. GetSportCatalog (anonymous, the same for everyone) answers the
// real 33-row catalogue unless a test passes its own 'core/getSportCatalog' handler.
import { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { vi } from 'vitest';

import { apiClient } from '../api/client';

import { sportCatalogDto } from './catalogueFixture';

export type CommandHandler = (body: Record<string, unknown>) => unknown;

const config = { headers: {} } as InternalAxiosRequestConfig;

export function httpError(status: number, data: unknown = {}, headers: Record<string, string> = {}): AxiosError {
  const response = { status, statusText: String(status), data, headers, config } as AxiosResponse;
  return new AxiosError(`Request failed with status code ${status}`, status >= 500 ? 'ERR_BAD_RESPONSE' : 'ERR_BAD_REQUEST', config, {}, response);
}

export function networkError(): AxiosError {
  return new AxiosError('Network Error', 'ERR_NETWORK', config, {});
}

const DEFAULT_HANDLERS: Record<string, CommandHandler> = {
  'core/getSportCatalog': () => sportCatalogDto(),
};

/** Routes posts to handlers by command path (e.g. 'athletes/getAthletes'). Returns the spy. */
export function mockCommands(handlers: Record<string, CommandHandler>) {
  const routes = { ...DEFAULT_HANDLERS, ...handlers };
  return vi.spyOn(apiClient, 'post').mockImplementation(async (url: string, body?: unknown) => {
    const handler = routes[url];
    if (!handler) throw new Error(`No mocked handler for ${url}`);
    const data = await handler((body ?? {}) as Record<string, unknown>);
    return { data, status: 200, statusText: 'OK', headers: {}, config } as AxiosResponse;
  });
}

/** The bodies posted to one command, in order. */
export function bodiesFor(spy: ReturnType<typeof mockCommands>, url: string): Record<string, unknown>[] {
  return spy.mock.calls.filter(([u]) => u === url).map(([, body]) => body as Record<string, unknown>);
}
