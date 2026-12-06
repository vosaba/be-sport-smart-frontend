import axios from 'axios';

import config from '../config';
import { attachApiInterceptors } from '../services/RestService';

/**
 * The one HTTP client for new code: the backend's command routes under /api/v1/, with the sign-in cookie. Its
 * answers feed the offline banner and the session-expired dialog (G6-C7, attachApiInterceptors).
 */
export const apiClient = attachApiInterceptors(axios.create({ baseURL: config.backend.baseUrl, withCredentials: true }));

/** Calls a command (every backend command is a POST with a JSON body). */
export async function command<TResponse>(path: string, body: object = {}): Promise<TResponse> {
  const response = await apiClient.post<TResponse>(path, body);
  return response.data;
}
