// Core commands used by new code, typed from the generated schema.
import type { AvailableMeasureWithPoints, GetAvailableMeasuresRequest } from './athletes.types';
import { command } from './client';
import { toSaveError } from './errors';
import type { components } from './schema';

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
  /** Share of sharpness, whole numbers adding up to 100 over all measures. Null until B2 serves it. */
  points: number | null;
}

export function toMeasure(m: AvailableMeasureWithPoints): Measure {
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

export const coreApi = {
  async getAvailableMeasures(request: GetAvailableMeasuresRequest = { includeFacility: true }): Promise<Measure[]> {
    try {
      const measures = await command<AvailableMeasureWithPoints[]>('core/getAvailableMeasures', request);
      return measures.filter((m) => !!m.name).map(toMeasure);
    } catch (error) {
      throw toSaveError(error);
    }
  },
};
