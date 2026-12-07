// A guest's Growth (G6-C3, guest p12 A): projected height at 18 is real; BMI, projected BMI and growth velocity are
// samples, drawn hatched with a "Sample" tag and "Create a free account". A guest's own BMI is never worked out or shown.
import type { GrowthData } from '../../domain/growthData';

/** The sample numbers the design draws (a made-up child, not the guest's). */
export const GUEST_SAMPLES = { bmi: 17.1, bmiAt18: 21.0, velocity: 3.1, heightAt18: 165 } as const;

/**
 * The guest's GrowthData: the real one with the three samples laid over it. Without a projection (no height yet, or the
 * metric could not be worked out) the projected height is a sample too, so the page never shows an empty headline.
 */
export function toGuestGrowth(data: GrowthData): GrowthData {
  const realHeight = data.metrics.heightAt18 !== null && data.heights.length > 0;
  return {
    ...data,
    metrics: {
      bmi: GUEST_SAMPLES.bmi,
      bmiAt18: GUEST_SAMPLES.bmiAt18,
      heightAt18: realHeight ? data.metrics.heightAt18 : GUEST_SAMPLES.heightAt18,
    },
    velocity: GUEST_SAMPLES.velocity,
    sample: { bmi: true, bmiAt18: true, velocity: true, ...(realHeight ? {} : { heightAt18: true }) },
  };
}
