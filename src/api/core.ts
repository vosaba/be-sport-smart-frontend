// Core commands used by new code, typed from the generated schema.
import { slugOf, type CatalogueSport, type SportCatalogue, type SportUse } from '../domain/sports/catalogue';

import { command } from './client';
import { saveError, toSaveError } from './errors';
import type { components } from './schema';
import type { AvailableMeasureDto, GetAvailableMeasuresRequest, SportCatalogDto, SportCatalogSportDto, SportUseDto } from './types';

type Schemas = components['schemas'];
export type MeasureType = Schemas['MeasureType'];
export type MeasureAvailability = Schemas['MeasureAvailability'];

/** A measure as pages use it (GetAvailableMeasures with includeFacility: true). */
export interface Measure {
  name: string;
  type: MeasureType;
  minValue: number | null;
  maxValue: number | null;
  availability: MeasureAvailability;
  measurableByUser: boolean;
  options: string[];
  /** Measured by a coach at a facility (shuttle run, throw, kick); never saved from home. */
  atFacility: boolean;
  /** Share of sharpness, whole numbers adding up to 100 over all measures (null if the server leaves it out). */
  points: number | null;
}

export function toMeasure(m: AvailableMeasureDto): Measure {
  return {
    name: m.name ?? '',
    type: m.type,
    minValue: m.minValue ?? null,
    maxValue: m.maxValue ?? null,
    availability: m.availability,
    measurableByUser: m.measurableByUser,
    options: m.options ?? [],
    atFacility: m.atFacility ?? m.availability === 'Facility',
    points: typeof m.points === 'number' ? m.points : null,
  };
}

/** The code GetSportCatalog answers (503, retryable) while its cache warms; also used for an empty answer. */
export const CATALOG_NOT_READY = 'CatalogNotReady';

/** `uses` as sent (levels 1 to 3, server order); null stays null (not profiled). */
const toUses = (uses: SportUseDto[] | null | undefined): SportUse[] | null => (uses
  ? uses
    .filter((u): u is SportUseDto & { measure: string } => !!u.measure && (u.level === 1 || u.level === 2 || u.level === 3))
    .map((u) => ({ measure: u.measure, level: u.level as SportUse['level'] }))
  : null);

const toProfile = (e: { uses?: SportUseDto[] | null; countsMost?: string[] | null }) => {
  const uses = toUses(e.uses);
  return { uses, countsMost: uses ? (e.countsMost ?? []) : [] };
};

const toCatalogueSport = (s: SportCatalogSportDto & { key: string }): CatalogueSport => ({
  key: s.key,
  slug: s.slug || slugOf(s.key),
  computation: s.computation ?? null,
  requires: s.requires ?? [],
  ...toProfile(s),
  positions: (s.positions ?? [])
    .filter((p): p is typeof p & { key: string } => !!p.key)
    .map((p) => ({ key: p.key, slug: p.slug || slugOf(p.key), requires: p.requires ?? [], ...toProfile(p) })),
});

/** GetSportCatalog's answer → the catalogue. An empty answer is "not ready", never a catalogue. */
export function toSportCatalogue(dto: SportCatalogDto): SportCatalogue {
  const sports = (dto.sports ?? []).filter((s): s is typeof s & { key: string } => !!s.key).map(toCatalogueSport);
  if (sports.length === 0) throw saveError('server', { code: CATALOG_NOT_READY });
  return { total: dto.total > 0 ? dto.total : sports.length, sports, profilesReady: dto.profilesReady === true };
}

/** One formula result: a number, or null for "NaN" and anything else that is not a finite number. */
export interface ComputationResult {
  name: string;
  result: number | null;
}

const toResultNumber = (value: unknown): number | null => {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
};

export const coreApi = {
  /**
   * EvaluateComputations: the stateless evaluation (no sign-in). A guest card sends its values here; the answer
   * lists only the computations a guest may see (a metric whose availability is User comes back missing).
   */
  async evaluateComputations(type: 'Sport' | 'Metric', measureValues: Record<string, string>, names?: string[]): Promise<ComputationResult[]> {
    try {
      const list = await command<{ name?: string | null; result?: unknown }[]>('core/evaluateComputations', { type, names: names ?? [], measureValues });
      return (list ?? []).filter((r) => !!r.name).map((r) => ({ name: r.name as string, result: toResultNumber(r.result) }));
    } catch (error) {
      throw toSaveError(error);
    }
  },

  async getAvailableMeasures(request: GetAvailableMeasuresRequest = { includeFacility: true }): Promise<Measure[]> {
    try {
      const measures = await command<AvailableMeasureDto[]>('core/getAvailableMeasures', request);
      return measures.filter((m) => !!m.name).map(toMeasure);
    } catch (error) {
      throw toSaveError(error);
    }
  },

  /**
   * GetSportCatalog (no sign-in). Rejects with a SaveError; while the server's cache warms (503) and for an empty
   * answer the code is CatalogNotReady, with `retryAfterMs` when the server says how long to wait.
   */
  async getSportCatalog(): Promise<SportCatalogue> {
    let dto: SportCatalogDto;
    try {
      dto = await command<SportCatalogDto>('core/getSportCatalog', {});
    } catch (error) {
      const e = toSaveError(error);
      const raw = e.data?.retryAfterSeconds;
      const seconds = typeof raw === 'number' || (typeof raw === 'string' && raw.trim() !== '') ? Number(raw) : NaN;
      if (e.code === CATALOG_NOT_READY && e.retryAfterMs === undefined && Number.isFinite(seconds)) e.retryAfterMs = seconds * 1000;
      throw e;
    }
    return toSportCatalogue(dto);
  },
};
