// The height chart's geometry (G3-C2), pure: domains, ticks, positions and label placement for HeightChart.tsx.
// Drawing rules from the design source (p08 Growth C, `_src/d_g3.py` `gchart`): plot margins, the today line, label
// offsets. The path to 18 is a straight dashed line (README architect decision 4): the formulas give only its end.
import { ageInYearsExact } from '../../domain/age';
import { localDate, shortDate, shortDateYear } from '../../domain/dates';
import type { GrowthData } from '../../domain/growthData';
import { ageRow } from '../scorecard/rightChild';

export type ChartVariant = 'wide' | 'small';

export interface HeightChartPoint {
  /** Age in years at the measurement (day-precise: HeightPoint.ageYears). */
  ageYears: number;
  cm: number;
  /** YYYY-MM-DD: the labels, the dots' titles and the text alternative read it. */
  date: string;
  source: 'Home' | 'Coach';
}

/** Drawing sizes per variant: the design's viewBox height and plot margins (left, right, top, bottom). */
export const CHART_FRAME: Record<ChartVariant, { width: number; height: number; L: number; R: number; T: number; B: number; headroom: number }> = {
  wide: { width: 1320, height: 430, L: 46, R: 156, T: 18, B: 42, headroom: 25 },
  small: { width: 347, height: 236, L: 34, R: 78, T: 16, B: 36, headroom: 5 },
};

export type ChartDomain = { x0: number; x1: number; y0: number; y1: number; xTicks: number[]; yTicks: number[]; adult: boolean };

export type DomainInput = {
  points: readonly Pick<HeightChartPoint, 'ageYears' | 'cm'>[];
  projection?: { cm: number } | null;
  todayAgeYears: number;
  variant: ChartVariant;
};

/**
 * x: from floor(min(first point's age, today's age)) to 18 (adults, 18 or older today: to the last point's age,
 * rounded up to a whole year). y: from floor((lowest − 5) / 5) × 5 to ceil((highest of points and projection +
 * headroom) / 10) × 10, a grid line every 10 cm. Ticks: every year (small: the multiples of 3 inside the domain,
 * or every year when fewer than two fit).
 * Without a height the y range is the age table's (G1-C2's "Right child?" table) for today's age.
 */
export function chartDomain({ points, projection, todayAgeYears, variant }: DomainInput): ChartDomain {
  const adult = todayAgeYears >= 18;
  const ages = points.map((p) => p.ageYears);
  const x0 = Math.floor(Math.min(...ages, todayAgeYears));
  const x1 = adult ? Math.max(x0 + 1, Math.ceil(Math.max(...ages, x0 + 1))) : 18;

  const projected = !adult && projection && Number.isFinite(projection.cm) ? [projection.cm] : [];
  const values = points.map((p) => p.cm);
  const [low, high] = values.length
    ? [Math.min(...values), Math.max(...values, ...projected)]
    : [ageRow(todayAgeYears).height[0], Math.max(ageRow(todayAgeYears).height[1], ...projected)];
  const y0 = Math.floor((low - 5) / 5) * 5;
  const y1 = Math.ceil((high + CHART_FRAME[variant].headroom) / 10) * 10;

  const yTicks: number[] = [];
  for (let v = Math.ceil(y0 / 10) * 10; v <= y1; v += 10) if (v > y0) yTicks.push(v);
  const years: number[] = [];
  for (let a = x0; a <= x1; a++) years.push(a);
  const threes = years.filter((a) => a % 3 === 0);
  // Small: the multiples of 3; a domain too short to hold two of them (a teenager, an adult) keeps every year.
  const xTicks = variant === 'wide' || threes.length < 2 ? years : threes;
  return { x0, x1, y0, y1, xTicks, yTicks, adult };
}

export type Scale = { X: (age: number) => number; Y: (cm: number) => number; plot: { left: number; right: number; top: number; bottom: number } };

export function chartScale(domain: ChartDomain, variant: ChartVariant, width: number): Scale {
  const { height, L, R, T, B } = CHART_FRAME[variant];
  const plot = { left: L, right: width - R, top: T, bottom: height - B };
  return {
    X: (age) => plot.left + ((age - domain.x0) / (domain.x1 - domain.x0)) * (plot.right - plot.left),
    Y: (cm) => plot.top + ((domain.y1 - cm) / (domain.y1 - domain.y0)) * (plot.bottom - plot.top),
    plot,
  };
}

// ------------------------------------------------------------------------------------------------ labels

/** Label sizes from `.gc-lab` / `.gc-sub` (wide 15 / 12.5 px, small 13.5 / 11.5 px). */
const FONT: Record<ChartVariant, { lab: number; sub: number }> = { wide: { lab: 15, sub: 12.5 }, small: { lab: 13.5, sub: 11.5 } };

/** A generous width estimate for Barlow text (no layout pass in SVG): 0.56 em per character. */
export const textWidth = (text: string, size: number): number => text.length * size * 0.56;

/** Two lines of text: the value at `y`, the note under it at `subY`. */
export type TwoLineLabel = { x: number; y: number; subY: number; anchor: 'start' | 'end'; lines: [string, string]; box: Box };
export type Box = { left: number; top: number; right: number; bottom: number };

function labelBox(x: number, y: number, anchor: 'start' | 'end', lines: [string, string], variant: ChartVariant, gap: number): Box {
  const f = FONT[variant];
  const w = Math.max(textWidth(lines[0], f.lab), textWidth(lines[1], f.sub));
  return { left: anchor === 'start' ? x : x - w, right: anchor === 'start' ? x + w : x, top: y - f.lab * 0.8, bottom: y + gap + f.sub * 0.25 };
}

export const overlaps = (a: Box, b: Box): boolean => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

export type ChartLabels = {
  /** The latest height: under and right of it, from the today line (the design's place). */
  latest: TwoLineLabel | null;
  /** The estimate at 18, right of the end marker. */
  end: TwoLineLabel | null;
};

export type LabelInput = {
  points: readonly HeightChartPoint[];
  projection: { cm: number } | null;
  todayAgeYears: number;
  domain: ChartDomain;
  scale: Scale;
  variant: ChartVariant;
  width: number;
  texts: { latest: [string, string] | null; end: [string, string] | null };
};

/**
 * Places the two labels. The latest label sits under the latest dot, starting at the today line (design); nudged up
 * when it would reach the age axis, and moved above-left of the dot when it would run into the end label or past
 * the plot (a height measured close to 18).
 */
export function placeLabels({ points, projection, todayAgeYears, domain, scale, variant, width, texts }: LabelInput): ChartLabels {
  const { X, Y, plot } = scale;
  const small = variant === 'small';
  const gap = small ? 14 : 16;

  let end: TwoLineLabel | null = null;
  if (texts.end && projection && !domain.adult) {
    const x = X(18) + (small ? 11 : 13);
    const y = Y(projection.cm) + 1;
    end = { x, y, subY: y + gap, anchor: 'start', lines: texts.end, box: labelBox(x, y, 'start', texts.end, variant, gap) };
  }

  let latest: TwoLineLabel | null = null;
  const last = points[points.length - 1];
  if (texts.latest && last) {
    const from = domain.adult ? X(last.ageYears) : Math.max(X(todayAgeYears), X(last.ageYears));
    let x = from + (small ? 6 : 8);
    let y = Y(last.cm) + (small ? 20 : 22);
    // Keep the second line above the age axis and its tick labels.
    const floor = plot.bottom - 6 - gap;
    if (y > floor) y = floor;
    let anchor: 'start' | 'end' = 'start';
    let box = labelBox(x, y, anchor, texts.latest, variant, gap);
    const limit = end ? end.box.left - 8 : width - 4;
    if (box.right > limit || (end && overlaps(box, end.box))) {
      anchor = 'end';
      x = X(last.ageYears) - 10;
      y = Math.max(plot.top + 14, Y(last.cm) - gap - 10);
      box = labelBox(x, y, anchor, texts.latest, variant, gap);
    }
    latest = { x, y, subY: y + gap, anchor, lines: texts.latest, box };
  }
  return { latest, end };
}

// ------------------------------------------------------------------------------------------------ from GrowthData

export type HeightChartData = {
  points: HeightChartPoint[];
  projection: { cm: number } | null;
  todayAgeYears: number;
};

/**
 * The chart's inputs from the growth object (for G3-C3 and G6): the measured heights, the estimate at 18 when the
 * formulas gave one, and today's age (to the day, as the points).
 */
export function heightChartData(data: GrowthData): HeightChartData {
  return {
    points: data.heights.map((h) => ({ ageYears: h.ageYears, cm: h.cm, date: h.date, source: h.source })),
    projection: data.metrics.heightAt18 === null ? null : { cm: data.metrics.heightAt18 },
    todayAgeYears: ageInYearsExact(data.subject.birthYear, data.subject.birthMonth, localDate(data.today)),
  };
}

/** "5 Sep 2026" (wide) or "5 Sep" (small): the latest label's date. */
export const labelDate = (date: string, variant: ChartVariant): string => (variant === 'small' ? shortDate(date) : shortDateYear(date));
