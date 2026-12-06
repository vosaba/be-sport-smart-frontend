import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  AVA, AVA_HISTORY, AVA_LATEST, AVA_METRICS, MIA, MIA_HISTORY, MIA_LATEST, MIA_METRICS, row, TODAY,
} from '../../../domain/__tests__/fixtures/growthFixtures';
import { buildGrowthData, type GrowthData } from '../../../domain/growthData';
import { pronounsFor } from '../../../domain/pronouns';
import i18nForTests from '../../../test/i18nForTests';
import { HeightChart, type HeightChartProps } from '../HeightChart';
import {
  CHART_FRAME, chartDomain, chartScale, heightChartData, overlaps, placeLabels, type ChartVariant, type HeightChartPoint,
} from '../heightChartModel';

// G3-C2: the "Road to 18" chart, on C1's design fixture (Ava: three heights, 163 at 18; Mia: one height) and the
// fixed clock of 5 Dec 2026.

vi.mock('../../../i18', () => import('../../../test/i18nForTests'));
afterEach(cleanup);

const ava = buildGrowthData({ athleteId: 'ava-id', athlete: AVA, latest: AVA_LATEST, metrics: AVA_METRICS, history: AVA_HISTORY, remeasureAfterDays: 90, today: TODAY })!;
const mia = buildGrowthData({ athleteId: 'mia-id', athlete: MIA, latest: MIA_LATEST, metrics: MIA_METRICS, history: MIA_HISTORY, remeasureAfterDays: 90, today: TODAY })!;
const she = pronounsFor('Female');

function draw(data: GrowthData, variant: ChartVariant, extra: Partial<HeightChartProps> = {}) {
  const chart = heightChartData(data);
  return render(
    <I18nextProvider i18n={i18nForTests}>
      <HeightChart {...chart} variant={variant} name={data.subject.name} pronoun={she} {...extra} />
    </I18nextProvider>,
  );
}

const svg = () => screen.getByTestId('height-chart');
const marks = (name: string) => svg().querySelectorAll(`[data-mark="${name}"]`);
const ticks = (axis: 'x' | 'y') => [...svg().querySelectorAll(`[data-tick="${axis}"] text`)].map((t) => Number(t.textContent));
const labelTexts = (cls: string) => [...svg().querySelectorAll(`.${cls} text`)].map((t) => t.textContent);

describe('scales', () => {
  const avaChart = heightChartData(ava);

  it('Ava (131.9 to 135.2 cm, 163 at 18): x 9 to 18; y 125 to 190 wide, 125 to 170 small', () => {
    const wide = chartDomain({ ...avaChart, variant: 'wide' });
    expect([wide.x0, wide.x1, wide.y0, wide.y1]).toEqual([9, 18, 125, 190]);
    expect(wide.yTicks).toEqual([130, 140, 150, 160, 170, 180, 190]);
    expect(wide.xTicks).toEqual([9, 10, 11, 12, 13, 14, 15, 16, 17, 18]);
    const small = chartDomain({ ...avaChart, variant: 'small' });
    expect([small.x0, small.x1, small.y0, small.y1]).toEqual([9, 18, 125, 170]);
    expect(small.yTicks).toEqual([130, 140, 150, 160, 170]);
    expect(small.xTicks).toEqual([9, 12, 15, 18]);
  });

  it('one height (Mia, 148 cm at 11, 165.4 at 18)', () => {
    const d = chartDomain({ ...heightChartData(mia), variant: 'wide' });
    expect([d.x0, d.x1, d.y0, d.y1, d.adult]).toEqual([11, 18, 140, 200, false]);
    expect(chartDomain({ ...heightChartData(mia), variant: 'small' }).xTicks).toEqual([12, 15, 18]);
  });

  it('small ticks from a domain that starts at 11: 12, 15, 18', () => {
    expect(chartDomain({ points: [{ ageYears: 11.2, cm: 140 }], projection: { cm: 160 }, todayAgeYears: 11.5, variant: 'small' }).xTicks).toEqual([12, 15, 18]);
  });

  it('small: a domain too short for two multiples of 3 keeps every year', () => {
    expect(chartDomain({ points: [{ ageYears: 16.7, cm: 176 }], projection: { cm: 178 }, todayAgeYears: 17.6, variant: 'small' }).xTicks).toEqual([16, 17, 18]);
  });

  it('an adult: to the last point\'s age (whole year up), no projection in y', () => {
    const d = chartDomain({ points: [{ ageYears: 17.2, cm: 170 }, { ageYears: 18.4, cm: 171 }], projection: { cm: 230 }, todayAgeYears: 18.6, variant: 'wide' });
    expect([d.x0, d.x1, d.y0, d.y1, d.adult]).toEqual([17, 19, 165, 200, true]);
  });

  it('no height: today\'s age to 18 and the age table\'s range', () => {
    const d = chartDomain({ points: [], projection: null, todayAgeYears: 9.9, variant: 'wide' });
    expect([d.x0, d.x1, d.y0, d.y1]).toEqual([9, 18, 105, 180]); // age 9: 114 to 150 cm
  });

  it('today before the first point (a guest height dated today) still starts x at today', () => {
    const d = chartDomain({ points: [{ ageYears: 9.92, cm: 135 }], projection: { cm: 163 }, todayAgeYears: 9.92, variant: 'wide' });
    expect(d.x0).toBe(9);
  });
});

describe('marks', () => {
  it('Ava: one dot per height, the solid line, the dashed path and the end marker', () => {
    draw(ava, 'wide');
    expect(marks('dot')).toHaveLength(3);
    expect(marks('line')).toHaveLength(1);
    expect(marks('path')).toHaveLength(1);
    expect(marks('end')).toHaveLength(1);
    expect(marks('today')).toHaveLength(1);
    expect(within(svg() as unknown as HTMLElement).getByText('today')).toBeTruthy();
  });

  it('the today line starts 10 cm above the highest mark (wide, as the design: 173 cm for Ava), at the top when small', () => {
    draw(ava, 'wide', { width: 1320 });
    const domain = chartDomain({ ...heightChartData(ava), variant: 'wide' });
    const { Y } = chartScale(domain, 'wide', 1320);
    expect(Number(marks('today')[0].querySelector('line')?.getAttribute('y1'))).toBeCloseTo(Y(173));
    cleanup();
    draw(ava, 'small', { width: 347 });
    expect(Number(marks('today')[0].querySelector('line')?.getAttribute('y1'))).toBe(CHART_FRAME.small.T + 4);
  });

  it('the path is one straight dashed line from the latest dot to the end marker; nothing else in between', () => {
    draw(ava, 'wide', { width: 1320 });
    const path = marks('path')[0];
    const dots = marks('dot');
    const latest = dots[dots.length - 1];
    const end = marks('end')[0];
    expect(path.tagName.toLowerCase()).toBe('line');
    expect(path.getAttribute('class')).toBe('gc-proj');
    expect(Number(path.getAttribute('x1'))).toBeCloseTo(Number(latest.getAttribute('cx')));
    expect(Number(path.getAttribute('y1'))).toBeCloseTo(Number(latest.getAttribute('cy')));
    expect(Number(path.getAttribute('x2'))).toBeCloseTo(Number(end.getAttribute('cx')));
    expect(Number(path.getAttribute('y2'))).toBeCloseTo(Number(end.getAttribute('cy')));
    // No crosshair, tooltip or label between the latest point and 18 (README architect decision 4).
    const x0 = Number(latest.getAttribute('cx'));
    const x1 = Number(end.getAttribute('cx'));
    const between = [...svg().querySelectorAll('circle, rect, [data-mark]')].filter((el) => {
      const cx = Number(el.getAttribute('cx') ?? el.getAttribute('x') ?? NaN);
      return cx > x0 + 1 && cx < x1 - 1;
    });
    expect(between).toEqual([]);
    expect(svg().querySelectorAll('.gc-tip, .gc-cross, rect')).toHaveLength(0);
    // Only the dots carry titles.
    expect([...svg().querySelectorAll('title')].map((t) => t.parentElement?.getAttribute('data-mark'))).toEqual(['dot', 'dot', 'dot']);
  });

  it('measured and estimated differ by more than colour: solid vs dashed, filled vs hollow', () => {
    draw(ava, 'wide');
    expect(marks('line')[0].getAttribute('class')).toBe('gc-line');
    expect(marks('path')[0].getAttribute('class')).toBe('gc-proj');
    expect(marks('dot')[0].getAttribute('class')).toBe('gc-dot');
    expect(marks('end')[0].getAttribute('class')).toBe('gc-end');
  });

  it('one height: a dot and the end marker, no line and no dashed path', () => {
    draw(mia, 'wide');
    expect(marks('dot')).toHaveLength(1);
    expect(marks('line')).toHaveLength(0);
    expect(marks('path')).toHaveLength(0);
    expect(marks('end')).toHaveLength(1);
  });

  it('two heights and no projection: the line, no path, no end marker', () => {
    const data = { ...ava, heights: ava.heights.slice(1), metrics: { ...ava.metrics, heightAt18: null } };
    draw(data, 'wide');
    expect(marks('line')).toHaveLength(1);
    expect(marks('path')).toHaveLength(0);
    expect(marks('end')).toHaveLength(0);
    expect(labelTexts('gc-label--end')).toEqual([]);
  });

  it('an adult: measured points only, no today-to-18 marks', () => {
    const adult = buildGrowthData({ athleteId: 'x', athlete: { ...AVA, birthYear: 2008, birthMonth: 6 }, latest: {}, metrics: { height_at_18: 175, bmi: null, bmi_at_18: null },
      history: [row('height', '2025-11-01', '172'), row('height', '2026-11-01', '174')], remeasureAfterDays: 90, today: TODAY })!;
    draw(adult, 'wide');
    expect(marks('dot')).toHaveLength(2);
    expect(marks('line')).toHaveLength(1);
    expect(marks('path')).toHaveLength(0);
    expect(marks('end')).toHaveLength(0);
    expect(marks('today')).toHaveLength(0);
    expect(screen.queryByText('Estimated path to 18')).toBeNull();
    expect(svg().getAttribute('aria-label')).not.toContain('Estimated');
  });

  it('coach heights use the same dot; their title says so', () => {
    const data = { ...ava, heights: ava.heights.map((h, i) => (i === 1 ? { ...h, source: 'Coach' as const } : h)) };
    draw(data, 'wide');
    const dots = marks('dot');
    expect(dots[1].getAttribute('class')).toBe('gc-dot');
    expect(dots[1].querySelector('title')?.textContent).toBe('133.8 cm on 6 Jun 2026, measured by a coach');
    expect(dots[0].querySelector('title')?.textContent).toBe('131.9 cm on 7 Feb 2026');
  });

  it('wide ticks every year with 18 bold; cm ticks every 10', () => {
    draw(ava, 'wide');
    expect(ticks('x')).toEqual([9, 10, 11, 12, 13, 14, 15, 16, 17, 18]);
    expect(ticks('y')).toEqual([130, 140, 150, 160, 170, 180, 190]);
    const bold = [...svg().querySelectorAll('.gc-tick.b')].map((t) => t.textContent);
    expect(bold).toEqual(['18']);
    expect(screen.getByText('age in years')).toBeTruthy();
  });

  it('small ticks: 9, 12, 15, 18 for Ava', () => {
    draw(ava, 'small');
    expect(ticks('x')).toEqual([9, 12, 15, 18]);
    expect(ticks('y')).toEqual([130, 140, 150, 160, 170]);
  });
});

describe('labels', () => {
  it('wide: "about 163 cm" / "at 18 · estimate"; "135.2 cm" / "5 Sep 2026 · latest of 3"', () => {
    draw(ava, 'wide');
    expect(labelTexts('gc-label--end')).toEqual(['about 163 cm', 'at 18 · estimate']);
    expect(labelTexts('gc-label--latest')).toEqual(['135.2 cm', '5 Sep 2026 · latest of 3']);
  });

  it('small: "about 163" / "cm at 18"; "135.2 cm" / "5 Sep"', () => {
    draw(ava, 'small');
    expect(labelTexts('gc-label--end')).toEqual(['about 163', 'cm at 18']);
    expect(labelTexts('gc-label--latest')).toEqual(['135.2 cm', '5 Sep']);
  });

  it('one height: "the only height so far"; "148 cm" as typed; the estimate rounds', () => {
    draw(mia, 'wide');
    expect(labelTexts('gc-label--latest')).toEqual(['148 cm', '12 Sep 2026 · the only height so far']);
    expect(labelTexts('gc-label--end')).toEqual(['about 165 cm', 'at 18 · estimate']);
  });

  const cases: [string, HeightChartPoint[], number, number][] = [
    ['Ava', heightChartData(ava).points, 163, heightChartData(ava).todayAgeYears],
    ['two heights a week apart', [{ ageYears: 9.6, cm: 135.0, date: '2026-08-29', source: 'Home' }, { ageYears: 9.62, cm: 135.2, date: '2026-09-05', source: 'Home' }], 163, 9.92],
    ['the latest measured today', [{ ageYears: 9.4, cm: 133.8, date: '2026-06-06', source: 'Home' }, { ageYears: 9.92, cm: 136.4, date: '2026-12-05', source: 'Home' }], 163, 9.92],
    ['the latest height the lowest (a fall)', [{ ageYears: 9.4, cm: 136, date: '2026-06-06', source: 'Home' }, { ageYears: 9.66, cm: 135.2, date: '2026-09-05', source: 'Home' }], 163, 9.92],
    ['close to 18, projection near the latest', [{ ageYears: 17.0, cm: 171, date: '2025-12-01', source: 'Home' }, { ageYears: 17.6, cm: 172, date: '2026-07-01', source: 'Home' }], 172.5, 17.9],
    ['one height close to 18', [{ ageYears: 17.7, cm: 160, date: '2026-09-01', source: 'Home' }], 161, 17.9],
  ];

  it.each(cases)('%s: labels stay inside the drawing, off the axis and apart (wide and small)', (_name, points, cm, todayAgeYears) => {
    for (const variant of ['wide', 'small'] as const) {
      for (const width of variant === 'wide' ? [1320, 900, 640] : [347, 300]) {
        const domain = chartDomain({ points, projection: { cm }, todayAgeYears, variant });
        const scale = chartScale(domain, variant, width);
        const texts = variant === 'wide'
          ? { latest: [`${points[points.length - 1].cm} cm`, '5 Sep 2026 · latest of 3'] as [string, string], end: [`about ${Math.round(cm)} cm`, 'at 18 · estimate'] as [string, string] }
          : { latest: [`${points[points.length - 1].cm} cm`, '5 Sep'] as [string, string], end: [`about ${Math.round(cm)}`, 'cm at 18'] as [string, string] };
        const { latest, end } = placeLabels({ points, projection: { cm }, todayAgeYears, domain, scale, variant, width, texts });
        const where = `${variant} ${width}`;
        expect(latest, where).not.toBeNull();
        expect(end, where).not.toBeNull();
        expect(overlaps(latest!.box, end!.box), where).toBe(false);
        expect(latest!.box.left, where).toBeGreaterThanOrEqual(0);
        expect(latest!.box.right, where).toBeLessThanOrEqual(width);
        expect(end!.box.right, where).toBeLessThanOrEqual(width + 2);
        expect(latest!.box.bottom, where).toBeLessThanOrEqual(scale.plot.bottom);
        expect(latest!.box.top, where).toBeGreaterThanOrEqual(0);
        expect(CHART_FRAME[variant].height).toBeGreaterThan(scale.plot.bottom);
      }
    }
  });
});

describe('one-height message', () => {
  it('Mia, wide: with remeasureDue\'s date (11 Dec)', () => {
    draw(mia, 'wide', { oneHeightMessage: { dueOn: mia.remeasure!.dueOn } });
    expect(screen.getByTestId('height-chart-message').textContent).toBe(
      'Measure again around 11 Dec to see the line. One height gives the estimate at 18; two or more draw how she is growing.',
    );
    // Wide: inside the plot.
    expect(screen.getByTestId('height-chart-message').parentElement?.className).toBe('gc-plot');
  });

  it('without a date (guests): "in a few months"; small: under the legend', () => {
    draw(mia, 'small', { oneHeightMessage: { dueOn: null } });
    const message = screen.getByTestId('height-chart-message');
    expect(message.textContent).toContain('Measure again in a few months to see the line.');
    expect(message.previousElementSibling?.className).toBe('gc-leg');
  });

  it('due: "now"; "they" reads "how they are growing"', () => {
    draw(mia, 'wide', { oneHeightMessage: { dueOn: '2026-12-04', due: true }, pronoun: pronounsFor(null) });
    expect(screen.getByTestId('height-chart-message').textContent).toBe(
      'Measure again now to see the line. One height gives the estimate at 18; two or more draw how they are growing.',
    );
  });

  it('not shown with two or more heights', () => {
    draw(ava, 'wide', { oneHeightMessage: { dueOn: '2026-12-04' } });
    expect(screen.queryByTestId('height-chart-message')).toBeNull();
  });
});

describe('legend, overlay and text alternative', () => {
  it('wide legend; "Show as a table" points at #heights and moves focus there', async () => {
    const user = userEvent.setup();
    const log = document.createElement('section');
    log.id = 'heights';
    document.body.appendChild(log);
    draw(ava, 'wide');
    expect(screen.getByText('Height in cm, by age')).toBeTruthy();
    expect(screen.getByText('Measured at home')).toBeTruthy();
    expect(screen.getByText('Estimated path to 18')).toBeTruthy();
    const link = screen.getByRole('link', { name: 'Show as a table' });
    expect(link.getAttribute('href')).toBe('#heights');
    await user.click(link);
    expect(document.activeElement).toBe(log);
    log.remove();
  });

  it('small legend: "Measured", "Estimate", no table link', () => {
    draw(ava, 'small');
    expect(screen.getByText('Measured')).toBeTruthy();
    expect(screen.getByText('Estimate')).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('role img with every height and the estimate', () => {
    draw(ava, 'wide');
    expect(svg().getAttribute('role')).toBe('img');
    expect(svg().getAttribute('aria-label')).toBe(
      'Ava’s height by age: 131.9 cm on 7 Feb 2026, 133.8 cm on 6 Jun 2026, 135.2 cm on 5 Sep 2026. Estimated height at 18: about 163 cm.',
    );
  });

  it('no heights: says so, and shows the empty message', () => {
    const none = buildGrowthData({ athleteId: 'x', athlete: AVA, latest: {}, metrics: null, history: [], remeasureAfterDays: 90, today: TODAY })!;
    draw(none, 'wide', { emptyMessage: <p>Add Ava’s height to see the estimate at 18.</p> });
    expect(svg().getAttribute('aria-label')).toBe('Ava’s height by age: no heights yet.');
    expect(marks('dot')).toHaveLength(0);
    expect(marks('today')).toHaveLength(1);
    expect(Number(marks('today')[0].querySelector('line')?.getAttribute('y1'))).toBe(CHART_FRAME.wide.T + 4);
    expect(screen.getByText('Add Ava’s height to see the estimate at 18.')).toBeTruthy();
  });

  it('the overlay sits in the plot (wide only)', () => {
    draw(ava, 'wide', { children: <div>Projected height at 18</div> });
    expect(screen.getByText('Projected height at 18').parentElement?.className).toBe('gc-over');
    cleanup();
    draw(ava, 'small', { children: <div>Projected height at 18</div> });
    expect(screen.queryByText('Projected height at 18')).toBeNull();
  });
});
