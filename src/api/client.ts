import axios from 'axios';

import config from '../config';

/** The one HTTP client for new code: the backend's command routes under /api/v1/, with the sign-in cookie. */
export const apiClient = axios.create({ baseURL: config.backend.baseUrl, withCredentials: true });

/** Calls a command (every backend command is a POST with a JSON body). */
export async function command<TResponse>(path: string, body: object = {}): Promise<TResponse> {
  const response = await apiClient.post<TResponse>(path, body);
  return response.data;
}
