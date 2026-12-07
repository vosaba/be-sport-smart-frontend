import axios, { type AxiosError, type AxiosInstance, type InternalAxiosRequestConfig, isAxiosError } from 'axios';

// ------------------------------------------------------------------------------------------------ shared states (G6-C7)
//
// Every axios instance of the app (the typed apiClient in src/api/client.ts and the services below) gets the same
// response interceptor. It only reports; the app wires the reports to its stores (src/features/states/SharedStates):
// - a call that got no answer at all (network error, not a cancel) → onNetworkError (the announcer strip says "offline");
// - any answer, success or error → onReachable (the strip hides once the server answers again);
// - a 401 on a call sent and answered while signed in → onSessionExpired, except for the sign-in family of calls
//   (a wrong password is a 401 too) and calls made as a guest. The error still rejects as before, so every caller
//   keeps its own handling (G1's queue keeps the stamp as 'unauthorized').
// This module imports no store, so the stores' own API modules can use it without an import cycle.

export interface ApiSessionHooks {
  /** True while the app holds a signed-in user. */
  isSignedIn: () => boolean;
  onSessionExpired: () => void;
  onNetworkError: () => void;
  onReachable: () => void;
}

let hooks: Partial<ApiSessionHooks> = {};

/** Wires the interceptors to the app (SharedStates). Returns the function that unwires them. */
export function setApiSessionHooks(next: Partial<ApiSessionHooks>): () => void {
  hooks = next;
  return () => {
    if (hooks === next) hooks = {};
  };
}

/**
 * Calls whose 401 means "wrong email or password" or "not signed in yet", never "the session ran out"; and the shared
 * link's read (G6-C6), which is anonymous by design: a bad or old code can never sign anyone out.
 */
const SIGN_IN_CALLS = /(?:^|\/)(?:identity\/+(?:signIn|signUp|signOut|signInOAuth|requestPasswordReset|resetPassword)|athletes\/+getSharedAthlete)(?:$|[/?#])/i;

const SENT_SIGNED_IN = Symbol.for('bss.sentSignedIn');
type MarkedConfig = InternalAxiosRequestConfig & { [SENT_SIGNED_IN]?: boolean };

function callPath(config: InternalAxiosRequestConfig | undefined): string {
  if (!config) return '';
  const base = (config.baseURL ?? '').replace(/\/+$/, '');
  const url = (config.url ?? '').replace(/^\/+/, '');
  return base && url ? `${base}/${url}` : base || url;
}

/** True when a 401 on this call is a sign-in matter, not an expired session. */
export function isSignInCall(config: InternalAxiosRequestConfig | undefined): boolean {
  return SIGN_IN_CALLS.test(callPath(config));
}

function reportError(error: unknown): void {
  if (!isAxiosError(error)) return;
  const e = error as AxiosError;
  if (!e.response) {
    if (e.code !== 'ERR_CANCELED') hooks.onNetworkError?.();
    return;
  }
  hooks.onReachable?.();
  if (e.response.status !== 401) return;
  const config = e.config as MarkedConfig | undefined;
  // A guest call (sent signed out), the sign-in calls, and a 401 after the app already signed out are not expiry.
  if (!config?.[SENT_SIGNED_IN] || isSignInCall(config) || !hooks.isSignedIn?.()) return;
  hooks.onSessionExpired?.();
}

const attached = new WeakSet<AxiosInstance>();

/** Adds the shared-states interceptors to an axios instance (once). */
export function attachApiInterceptors(instance: AxiosInstance): AxiosInstance {
  if (attached.has(instance)) return instance;
  attached.add(instance);
  instance.interceptors.request.use((config) => {
    (config as MarkedConfig)[SENT_SIGNED_IN] = hooks.isSignedIn?.() ?? false;
    return config;
  });
  instance.interceptors.response.use(
    (response) => {
      hooks.onReachable?.();
      return response;
    },
    (error: unknown) => {
      reportError(error);
      return Promise.reject(error);
    },
  );
  return instance;
}

// ------------------------------------------------------------------------------------------------ services

export interface QueryOptions {
  top?: number;
  skip?: number;
}

export interface Entity {
  id?: string;
  created?: Date;
  updated?: Date
}

export abstract class RestServiceBase {
  protected client: AxiosInstance;

  public constructor(baseUrl: string, baseRoute: string) {
    this.client = attachApiInterceptors(axios.create({
      baseURL: `${baseUrl}${baseRoute}`
    }));
  }

  public async post<T>(url: string, data?: object): Promise<T> {
    const response = await this.client.request<T>({
      method: 'POST',
      url,
      data: data || {},
      withCredentials: true
    });

    return response.data;
  }
}

export abstract class RestService<T extends Entity> extends RestServiceBase {

  public constructor(baseUrl: string, baseRoute: string) {
    super(baseUrl, baseRoute);
  }

  public async getList(queryOptions?: QueryOptions): Promise<T[]> {
    const response = await this.client.request<T[]>({
      method: 'GET',
      data: queryOptions
    });

    return response.data;
  }

  public async getEntity(id: string): Promise<T> {
    const response = await this.client.request<T>({
      method: 'GET',
      url: id
    });

    return response.data
  }

  public async saveEntity(entity: T): Promise<T> {
    return entity.id
      ? await this.putEntity(entity)
      : await this.postEntity(entity);
  }

  public async deleteEntity(id: string): Promise<void> {
    await this.client.request<void>({
      method: 'DELETE',
      url: id
    });
  }

  private async postEntity(entity: T): Promise<T> {
    const response = await this.client.request<T>({
      method: 'POST',
      data: entity
    });

    return response.data;
  }

  private async putEntity(entity: T): Promise<T> {
    const response = await this.client.request<T>({
      method: 'PUT',
      url: entity.id,
      data: entity
    });

    return response.data;
  }

  public async patchEntity(id: string, entity: Partial<T>): Promise<T> {
    const response = await this.client.request<T>({
      method: 'PATCH',
      url: id,
      data: entity
    });

    return response.data;
  }
}
