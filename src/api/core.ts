// Core commands used by new code, typed from the generated schema.
import { command } from './client';
import { toSaveError } from './errors';
import type { components } from './schema';
import type { AvailableMeasureDto, GetAvailableMeasuresRequest } from './types';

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

export const coreApi = {
  async getAvailableMeasures(request: GetAvailableMeasuresRequest = { includeFacility: true }): Promise<Measure[]> {
    try {
      const measures = await command<AvailableMeasureDto[]>('core/getAvailableMeasures', request);
      return measures.filter((m) => !!m.name).map(toMeasure);
    } catch (error) {
      throw toSaveError(error);
    }
  },
};
