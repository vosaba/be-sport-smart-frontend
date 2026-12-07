// The read-only link (G6-C5's commands; G6-C6's page and dialog). The parent's three commands need the sign-in; the
// shared read is anonymous and is sent without cookies, so a bad or old code can never look like a lost session.
// Only a SHA-256 of a code is stored by the server (README decision 18): a code comes back once, from `create`.
import type { AthleteView, LatestValue, ProfileWarning, SportResult } from '../domain/athlete';

import { asColour, asGender, asNotation, toPlay } from './athletes';
import { apiClient, command } from './client';
import { type Measure, toMeasure } from './core';
import { toSaveError } from './errors';
import type {
  AthleteShareLinkStatusDto, CreateAthleteShareLinkRequest, CreatedAthleteShareLinkDto, GetSharedAthleteRequest,
  SharedAthleteResponse, SharedValueDto,
} from './types';

export const shareLinkCommands = {
  get: 'athletes/getAthleteShareLink',
  create: 'athletes/createAthleteShareLink',
  revoke: 'athletes/revokeAthleteShareLink',
  getShared: 'athletes/getSharedAthlete',
} as const;

/** Whether an athlete's link is on. Never the code. */
export interface ShareLinkStatus {
  active: boolean;
  /** ISO date-time (UTC); null when no link is on. */
  createdAt: string | null;
}

/** A link just made: the only answer that carries the code. */
export interface CreatedShareLink {
  code: string;
  createdAt: string;
}

async function call<T>(path: string, body: object): Promise<T> {
  try {
    return await command<T>(path, body);
  } catch (error) {
    throw toSaveError(error);
  }
}

/** What the shared page draws, in the app's own types. */
export interface SharedCard {
  /** No id and no birth date: the link never carries them. `id` is a fixed placeholder. */
  athlete: AthleteView;
  /** The owner's measure list, as the server built it (User-availability measures included). */
  measures: Measure[];
  latest: Record<string, LatestValue>;
  /** The 48 raw sport results (B4 ranks them on the client). */
  sports: SportResult[];
  sharpness: number;
  profileWarnings: ProfileWarning[];
}

export const SHARED_ATHLETE_ID = 'shared';

const toNumber = (value: unknown): number | null => {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
};

function toSharedLatest(values: SharedValueDto[] | null | undefined): Record<string, LatestValue> {
  const latest: Record<string, LatestValue> = {};
  for (const v of values ?? []) {
    if (!v.measure) continue;
    latest[v.measure] = v.hidden === true
      ? { measure: v.measure, value: null, notation: null, measuredOn: null, source: 'Home', hidden: true }
      : {
        measure: v.measure,
        value: v.value ?? null,
        notation: asNotation(v.notation),
        measuredOn: v.measuredOn ?? null,
        source: v.source ?? 'Home',
      };
  }
  return latest;
}

export function toSharedCard(r: SharedAthleteResponse): SharedCard {
  const a = r.athlete;
  return {
    athlete: {
      id: SHARED_ATHLETE_ID,
      name: a?.name ?? null,
      colour: asColour(a?.colour),
      age: a?.age ?? null,
      gender: a ? asGender(a.gender) : null,
      plays: (a?.plays ?? []).filter((p) => !!p.sport).map(toPlay),
    },
    measures: (r.measures ?? []).map(toMeasure),
    latest: toSharedLatest(r.values),
    sports: (r.sports ?? []).filter((s) => !!s.name).map((s) => ({ name: s.name as string, result: toNumber(s.result) })),
    sharpness: r.sharpness ?? 0,
    profileWarnings: r.profileWarnings ?? [],
  };
}

export const shareLinksApi = {
  async getStatus(athleteId: string): Promise<ShareLinkStatus> {
    const r = await call<AthleteShareLinkStatusDto>(shareLinkCommands.get, { athleteId });
    return { active: r.active, createdAt: r.createdAt ?? null };
  },

  /** `replace`: turns the link that is on off and makes a new one (the old address stops working at once). */
  async create(athleteId: string, replace = false): Promise<CreatedShareLink> {
    const body: CreateAthleteShareLinkRequest = { athleteId, replace };
    const r = await call<CreatedAthleteShareLinkDto>(shareLinkCommands.create, body);
    return { code: r.code ?? '', createdAt: r.createdAt };
  },

  /** 204, empty body; idempotent. */
  async revoke(athleteId: string): Promise<void> {
    await call<unknown>(shareLinkCommands.revoke, { athleteId });
  },

  /**
   * Anonymous: no sign-in, no cookies. A malformed, unknown or turned-off code answers the same 404 (kind
   * 'notFound'); 429 after 30 opens a minute from one address (kind 'rateLimited').
   */
  async getShared(code: string): Promise<SharedCard> {
    const body: GetSharedAthleteRequest = { code };
    try {
      const response = await apiClient.post<SharedAthleteResponse>(shareLinkCommands.getShared, body, { withCredentials: false });
      return toSharedCard(response.data);
    } catch (error) {
      throw toSaveError(error);
    }
  },
};
