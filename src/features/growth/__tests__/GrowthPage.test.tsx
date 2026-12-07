import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { I18nextProvider } from 'react-i18next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  AVA, AVA_HISTORY, AVA_LATEST, avaSource, clockAt, MIA, MIA_HISTORY, miaSource, row, TODAY,
} from '../../../domain/__tests__/fixtures/growthFixtures';
import type { AthleteSource, HistoryRow, LatestValue } from '../../../domain/athlete';
import { resetClock, setClock } from '../../../domain/clock';
import { buildGrowthData } from '../../../domain/growthData';
import { AthleteSourceProvider } from '../../../stores/athleteSource';
import i18nForTests from '../../../test/i18nForTests';
import { makeAthleteResults, makeAthleteView } from '../../../test/makeAthleteSource';
import { GrowthPage } from '../GrowthPage';
import { GrowthView } from '../GrowthView';

// G3-C3: the Growth page on C1's design fixture (Ava: three heights; Mia: one) with the fixed clock of 5 Dec 2026 and
// the typed makeAthleteSource factory. The entry slip is G1's: openEntrySlip is mocked here (a real save runs in
// e2e/growth.spec.ts). "Measure again" runs through G1's real remeasureDue.

vi.mock('../../../i18', () => import('../../../test/i18nForTests'));

const slip = vi.hoisted(() => ({ open: vi.fn((request: unknown) => Promise.resolve({ saved: false, request })) }));
vi.mock('../../scorecard/entrySlipStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../scorecard/entrySlipStore')>()), openEntrySlip: slip.open,
}));

/** matchMedia for a screen `width` px wide: answers max-width and min-width queries. */
function setWidth(width: number) {
  window.matchMedia = ((query: string) => {
    const max = /max-width:\s*([\d.]+)px/.exec(query);
    const min = /min-width:\s*([\d.]+)px/.exec(query);
    const matches = (!max || width <= Number(max[1])) && (!min || width >= Number(min[1]));
    return {
      matches, media: query, onchange: null, addListener: () => undefined, removeListener: () => undefined,
      addEventListener: () => undefined, removeEventListener: () => undefined, dispatchEvent: () => false,
    };
  }) as unknown as typeof window.matchMedia;
}

function renderPage(initial: AthleteSource) {
  let setSource: (s: AthleteSource) => void = () => undefined;
  function Page() {
    const [source, set] = useState(initial);
    setSource = set;
    return (
      <I18nextProvider i18n={i18nForTests}>
        <AthleteSourceProvider source={source}><GrowthPage /></AthleteSourceProvider>
      </I18nextProvider>
    );
  }
  const view = render(<Page />);
  return { ...view, setSource: (s: AthleteSource) => act(() => setSource(s)) };
}

const ready = () => screen.findByRole('heading', { level: 1 });
const byTestId = (id: string) => screen.getByTestId(id);
const logRows = () => within(screen.getByRole('table')).getAllByRole('row').slice(1)
  .map((r) => [...r.querySelectorAll('th, td')].map((c) => c.textContent));

const latestRow = (measure: string, value: string, measuredOn: string): LatestValue => ({ measure, value, notation: null, measuredOn, source: 'Home' });

beforeEach(() => {
  setClock(() => TODAY);
  setWidth(1440);
  slip.open.mockClear();
});
afterEach(() => {
  cleanup();
  resetClock();
});

describe('history (Ava, 1440)', () => {
  it('header: title, the line with the pronoun and the date, the add button', async () => {
    renderPage(avaSource());
    expect(await ready()).toHaveTextContent('Ava’s growth');
    expect(byTestId('growth-sub')).toHaveTextContent('From her latest height and weight · 5 Sep 2026');
    expect(screen.getAllByRole('button', { name: 'Add today’s height' })).toHaveLength(2);
  });

  it('the three numbers on the chart', async () => {
    renderPage(avaSource());
    await ready();
    const numbers = byTestId('growth-numbers');
    expect(numbers.closest('.gc-over')).not.toBeNull();
    expect(byTestId('growth-height-at-18')).toHaveTextContent(/^Projected height at 18Estimateabout163cm$/);
    expect(byTestId('growth-velocity')).toHaveTextContent(/^Growth velocityEstimate3\.3cm\/yearaverage gain to 18$/);
    expect(byTestId('growth-since')).toHaveTextContent(/^Since 7 Feb\+3\.3cmthree heights in seven months$/);
  });

  it('the log: Today row, rows newest first with ages and "since" texts, the weight line', async () => {
    renderPage(avaSource());
    await ready();
    expect(screen.getByRole('table', { name: 'Ava’s heights' })).toHaveAttribute('id', 'heights');
    expect(screen.getByRole('heading', { name: 'Heights so far' })).toBeInTheDocument();
    expect(byTestId('growth-log-count')).toHaveTextContent('3 on the card');
    expect(screen.getAllByRole('columnheader').map((c) => c.textContent)).toEqual(['Date', 'Age', 'Height', 'Since the last one']);
    expect(logRows()).toEqual([
      ['Today, 5 Dec', '9 y 11 m', 'Add today’s height'],
      ['5 Sep 2026', '9 y 8 m', '135.2 cm', '+1.4 cm in 3 months'],
      ['6 Jun 2026', '9 y 5 m', '133.8 cm', '+1.9 cm in 4 months'],
      ['7 Feb 2026', '9 y 1 m', '131.9 cm', 'first height'],
    ]);
    expect(byTestId('growth-weight-foot')).toHaveTextContent('Weight for BMI: 30.5 kg on 5 Sep. Heights and weight are also boxes on the scorecard.');
  });

  it('a coach-measured height carries the "measured by a coach" stamp', async () => {
    const history = [...AVA_HISTORY.slice(0, 2), row('height', '2026-09-05', '135.2', { source: 'Coach' }), AVA_HISTORY[3]];
    renderPage(avaSource({ loadHistory: () => Promise.resolve(history) }));
    await ready();
    const rows = within(screen.getByRole('table')).getAllByRole('row');
    expect(within(rows[2]).getByRole('img', { name: 'Measured by a coach' })).toBeInTheDocument();
    expect(within(rows[3]).queryByRole('img', { name: 'Measured by a coach' })).toBeNull();
  });

  it('the BMI pair and "What it means", word for word', async () => {
    renderPage(avaSource());
    await ready();
    expect(byTestId('growth-bmi-today')).toHaveTextContent(/^Today16\.730\.5 kg at 135\.2 cm$/);
    expect(byTestId('growth-bmi-at-18')).toHaveTextContent(/^At 18Estimate20\.6on the usual path$/);
    expect(screen.getByText('kg/m². A number for the formulas, not a grade.')).toBeInTheDocument();
    expect(byTestId('growth-meaning')).toHaveTextContent(
      /^A number for the formulas, not a grade\. The standings use these to match sports to Ava’s build as she grows\. There is no good or bad value here\.$/,
    );
    const bullets = within(byTestId('growth-meaning').parentElement!).getAllByRole('listitem').map((li) => li.textContent);
    expect(bullets).toEqual([
      'BMI is weight for height. In children it changes a lot with age.',
      'Projected values are estimates. They move a little with every new height.',
      'A question about her growth is a question for her doctor, not for this page.',
    ]);
  });

  it('heights as typed: Mia\'s "148 cm", never "148.0"', async () => {
    renderPage(miaSource());
    await ready();
    expect(screen.getAllByText('148 cm').length).toBeGreaterThan(0);
    expect(screen.queryByText(/148\.0/)).toBeNull();
  });
});

describe('phone (375)', () => {
  beforeEach(() => setWidth(375));

  it('order: numbers card, chart, log, BMI, meaning (short)', async () => {
    const { container } = renderPage(avaSource());
    await ready();
    const page = container.querySelector('[data-layout="phone"]')!;
    const order = [...page.children].map((el) => {
      if (el.matches('header')) return 'title';
      if (el.matches('[data-testid="growth-numbers"]')) return 'numbers';
      if (el.querySelector('[data-testid="height-chart"]')) return 'chart';
      if (el.querySelector('#heights')) return 'log';
      if (el.querySelector('[data-testid="growth-bmi-today"]')) return 'bmi';
      if (el.querySelector('[data-testid="growth-meaning"]')) return 'meaning';
      return el.className;
    });
    expect(order).toEqual(['title', 'numbers', 'chart', 'log', 'bmi', 'meaning']);
    expect(byTestId('growth-sub')).toHaveTextContent(/^From her latest height and weight · 5 Sep$/);
    expect(byTestId('growth-meaning')).toHaveTextContent(/as she grows\. Projected values are estimates\.$/);
    expect(screen.queryByText(/question for her doctor/)).toBeNull();
    expect(screen.queryByTestId('growth-since')).toBeNull();
    // The phone list: the add button on top, then "135.2 cm" / "5 Sep 2026 · +1.4 cm".
    const items = within(screen.getByRole('list', { name: 'Ava’s heights' })).getAllByRole('listitem');
    expect(within(items[0]).getByRole('button', { name: 'Add today’s height' })).toBeInTheDocument();
    expect(items.slice(1).map((li) => li.textContent)).toEqual([
      '135.2 cm5 Sep 2026 · +1.4 cm', '133.8 cm6 Jun 2026 · +1.9 cm', '131.9 cm7 Feb 2026 · first height',
    ]);
    // No add button in the phone header.
    expect(within(page.querySelector('header')!).queryByRole('button')).toBeNull();
  });

  it('the phone velocity wears the Estimate tag', async () => {
    renderPage(avaSource());
    await ready();
    expect(byTestId('growth-velocity')).toHaveTextContent(/^VelocityEstimate3\.3cm\/yr$/);
    expect(within(byTestId('growth-height-at-18')).getByText('Estimate')).toBeInTheDocument();
  });

  it('latest height at 17 y 7 m: velocity "—", "not available yet"', async () => {
    const teen = makeAthleteView({ id: 'teen-id', name: 'Leo', gender: 'Male', age: 17, birthYear: 2009, birthMonth: 5 });
    const history = [row('height', '2026-06-01', '176.2'), row('height', '2026-12-01', '177.0')];
    renderPage(avaSource({ athleteId: 'teen-id', athlete: teen, loadHistory: () => Promise.resolve(history), results: makeAthleteResults({ metrics: { bmi: 21, bmi_at_18: 21.4, height_at_18: 177.6 } }) }));
    await ready();
    expect(byTestId('growth-velocity')).toHaveTextContent(/^VelocityEstimate—not available yet$/);
  });
});

describe('one height (Mia)', () => {
  it('"· one height so far", the chart message, "needs a second height", "1 on the card", one row', async () => {
    renderPage(miaSource());
    await ready();
    expect(byTestId('growth-sub')).toHaveTextContent('From her latest height and weight · 12 Sep 2026 · one height so far');
    expect(byTestId('height-chart-message')).toHaveTextContent('Measure again around 11 Dec to see the line. One height gives the estimate at 18; two or more draw how she is growing.');
    expect(byTestId('growth-since')).toHaveTextContent(/^Since 12 Sep—needs a second height$/);
    expect(byTestId('growth-log-count')).toHaveTextContent('1 on the card');
    expect(logRows()).toEqual([['Today, 5 Dec', '11 y 4 m', 'Add today’s height'], ['12 Sep 2026', '11 y 1 m', '148 cm', 'first height']]);
    expect(screen.getByTestId('height-chart').querySelectorAll('[data-mark="path"]')).toHaveLength(0);
  });
});

describe('states not drawn (proposed copy)', () => {
  it('no height: the chart asks for one, the numbers read "—", BMI "needs height"', async () => {
    const latest = { age: AVA_LATEST.age, gender: AVA_LATEST.gender, weight: AVA_LATEST.weight };
    renderPage(avaSource({
      latest, loadHistory: () => Promise.resolve([AVA_HISTORY[3]]),
      results: makeAthleteResults({ metrics: { bmi: null, bmi_at_18: null, height_at_18: null } }),
    }));
    await ready();
    const empty = byTestId('growth-empty');
    expect(empty).toHaveTextContent('Add Ava’s height to see the estimate at 18.');
    await userEvent.click(within(empty).getByRole('button', { name: 'Add today’s height' }));
    expect(slip.open).toHaveBeenCalledWith({ athleteId: 'ava-id', measure: 'height', measuredOn: '2026-12-05' });
    expect(byTestId('growth-height-at-18')).toHaveTextContent(/^Projected height at 18Estimate—needs height$/);
    expect(byTestId('growth-velocity')).toHaveTextContent(/—needs height$/);
    expect(screen.queryByTestId('growth-since')).toBeNull();
    expect(byTestId('growth-bmi-today')).toHaveTextContent(/^Today—needs height$/);
    expect(byTestId('growth-bmi-at-18')).toHaveTextContent(/^At 18Estimate—needs height$/);
    expect(byTestId('growth-log-count')).toHaveTextContent('0 on the card');
    expect(byTestId('growth-sub')).toHaveTextContent('From her latest weight · 5 Sep 2026');
  });

  it('no height and no weight: "needs height and weight", "No height or weight yet."', async () => {
    renderPage(avaSource({
      latest: { age: AVA_LATEST.age, gender: AVA_LATEST.gender }, loadHistory: () => Promise.resolve([]),
      results: makeAthleteResults({ metrics: { bmi: null, bmi_at_18: null, height_at_18: null } }),
    }));
    await ready();
    expect(byTestId('growth-sub')).toHaveTextContent('No height or weight yet.');
    expect(byTestId('growth-bmi-today')).toHaveTextContent(/needs height and weight/);
  });

  it('no weight: BMI "—", "needs weight" and "Add weight" opens the weight slip; the log foot says so', async () => {
    const latest = Object.fromEntries(Object.entries(AVA_LATEST).filter(([measure]) => measure !== 'weight'));
    renderPage(avaSource({
      latest, loadHistory: () => Promise.resolve(AVA_HISTORY.slice(0, 3)),
      results: makeAthleteResults({ metrics: { bmi: null, bmi_at_18: null, height_at_18: 163 } }),
    }));
    await ready();
    expect(byTestId('growth-bmi-today')).toHaveTextContent(/^Today—needs weightAdd weight$/);
    expect(byTestId('growth-bmi-at-18')).toHaveTextContent(/^At 18Estimate—needs weight$/);
    await userEvent.click(screen.getByRole('button', { name: 'Add weight' }));
    expect(slip.open).toHaveBeenCalledWith({ athleteId: 'ava-id', measure: 'weight', measuredOn: '2026-12-05' });
    expect(byTestId('growth-weight-foot')).toHaveTextContent('No weight yet. Weight is a box on the scorecard.');
    expect(byTestId('growth-sub')).toHaveTextContent('From her latest height · 5 Sep 2026');
  });

  it('adult (18 or older): no projected height, velocity or BMI at 18; "Projections stop at 18."', async () => {
    const adult = makeAthleteView({ id: 'adult-id', name: 'Sam', gender: 'Male', age: 19, birthYear: 2007, birthMonth: 1 });
    renderPage(avaSource({ athleteId: 'adult-id', athlete: adult, loadHistory: () => Promise.resolve([row('height', '2025-11-01', '177.4'), row('height', '2026-11-01', '178.1'), row('weight', '2026-11-01', '70')]) }));
    await ready();
    expect(byTestId('growth-adult')).toHaveTextContent('Projections stop at 18.');
    expect(screen.queryByTestId('growth-height-at-18')).toBeNull();
    expect(screen.queryByTestId('growth-velocity')).toBeNull();
    expect(screen.queryByTestId('growth-bmi-at-18')).toBeNull();
    expect(byTestId('growth-bmi-today')).toBeInTheDocument();
    expect(byTestId('growth-since')).toHaveTextContent('+0.7');
  });

  it('a metric without a result: "—" and "not available yet"', async () => {
    renderPage(avaSource({ results: makeAthleteResults({ metrics: { bmi: 16.7, bmi_at_18: null, height_at_18: null } }) }));
    await ready();
    expect(byTestId('growth-height-at-18')).toHaveTextContent(/^Projected height at 18Estimate—not available yet$/);
    expect(byTestId('growth-velocity')).toHaveTextContent(/^Growth velocityEstimate—not available yet$/);
    expect(byTestId('growth-bmi-at-18')).toHaveTextContent(/^At 18Estimate—not available yet$/);
    expect(byTestId('growth-bmi-today')).toHaveTextContent(/^Today16\.7/);
  });
});

describe('measure again (G1-C2\'s remeasureDue, interval from the source)', () => {
  it('"Measure again on 4 Dec." on 3 Dec', async () => {
    setClock(() => clockAt('2026-12-03'));
    renderPage(avaSource());
    await ready();
    expect(byTestId('growth-remeasure')).toHaveTextContent(/^Measure again on 4 Dec\.$/);
  });

  it('"Time to measure again." from 4 Dec, the Today row\'s button as the action', async () => {
    setClock(() => clockAt('2026-12-04'));
    renderPage(avaSource());
    await ready();
    expect(byTestId('growth-remeasure')).toHaveTextContent(/^Time to measure again\.$/);
    expect(within(byTestId('growth-today-add')).getByRole('button', { name: 'Add today’s height' })).toBeInTheDocument();
  });

  it('the source\'s interval moves the date (30 days: due since 5 Oct)', async () => {
    setClock(() => clockAt('2026-10-01'));
    renderPage(avaSource({ remeasureAfterDays: 30 }));
    await ready();
    expect(byTestId('growth-remeasure')).toHaveTextContent('Measure again on 5 Oct.');
  });

  it('no line with one height (the chart message has it), with no height, or for a guest', async () => {
    const one = renderPage(miaSource());
    await ready();
    expect(screen.queryByTestId('growth-remeasure')).toBeNull();
    one.unmount();
    const none = renderPage(avaSource({ loadHistory: () => Promise.resolve([]), latest: { age: AVA_LATEST.age } }));
    await ready();
    expect(screen.queryByTestId('growth-remeasure')).toBeNull();
    none.unmount();
    renderPage(avaSource({ kind: 'guest', athleteId: 'guest-card', loadHistory: () => Promise.resolve([]) }));
    await ready();
    expect(screen.queryByTestId('growth-remeasure')).toBeNull();
  });
});

describe('"Add today’s height"', () => {
  beforeEach(() => {
    vi.stubEnv('TZ', 'America/Los_Angeles');
    // 23:30 on 5 Dec in UTC−8: UTC is already 6 Dec.
    setClock(() => new Date(Date.UTC(2026, 11, 6, 7, 30)));
  });
  afterEach(() => { vi.unstubAllEnvs(); });

  const expected = { athleteId: 'ava-id', measure: 'height', measuredOn: '2026-12-05' };

  it('the header button and the Today row open the slip with the local date', async () => {
    expect(new Date().getTimezoneOffset()).toBeGreaterThan(0);
    renderPage(avaSource());
    await ready();
    await userEvent.click(within(screen.getByRole('banner')).getByRole('button', { name: 'Add today’s height' }));
    expect(slip.open).toHaveBeenLastCalledWith(expected);
    await userEvent.click(within(byTestId('growth-today-add')).getByRole('button', { name: 'Add today’s height' }));
    expect(slip.open).toHaveBeenLastCalledWith(expected);
    expect(slip.open).toHaveBeenCalledTimes(2);
  });

  it('the phone list\'s button', async () => {
    setWidth(375);
    renderPage(avaSource());
    await ready();
    await userEvent.click(within(screen.getByRole('list', { name: 'Ava’s heights' })).getByRole('button', { name: 'Add today’s height' }));
    expect(slip.open).toHaveBeenCalledWith(expected);
  });

  it('after a save the new row is on top and the Today add row is gone; its button reopens the slip', async () => {
    const view = renderPage(avaSource());
    await ready();
    await userEvent.click(within(byTestId('growth-today-add')).getByRole('button', { name: 'Add today’s height' }));
    // The slip saved: the source refreshes with the new latest values and history.
    const saved: HistoryRow[] = [...AVA_HISTORY, row('height', '2026-12-05', '136.4')];
    view.setSource(avaSource({ latest: { ...AVA_LATEST, height: latestRow('height', '136.4', '2026-12-05') }, loadHistory: () => Promise.resolve(saved) }));
    await waitFor(() => expect(byTestId('growth-log-count')).toHaveTextContent('4 on the card'));
    expect(screen.queryByTestId('growth-today-add')).toBeNull();
    expect(logRows()[0]).toEqual(['Today, 5 Dec', '9 y 11 m', '136.4 cm', '+1.2 cm in 3 months Change']);
    await userEvent.click(screen.getByRole('button', { name: 'Change today’s height' }));
    expect(slip.open).toHaveBeenLastCalledWith(expected);
  });
});

describe('loading and errors', () => {
  it('loading: a skeleton of the numbers, chart and log', () => {
    renderPage(avaSource({ status: 'loading', results: null, loadHistory: () => new Promise(() => undefined) }));
    const skeleton = byTestId('growth-skeleton');
    expect(skeleton).toHaveAttribute('aria-busy', 'true');
    expect(skeleton.querySelectorAll('[data-skel]')).toHaveLength(3);
  });

  it('an error keeps the last data and offers Retry, which refreshes the source', async () => {
    const refresh = vi.fn(() => Promise.resolve());
    const view = renderPage(avaSource({ refresh }));
    await ready();
    view.setSource(avaSource({ refresh, status: 'error' }));
    const toast = await screen.findByRole('alert');
    expect(toast).toHaveTextContent('Couldn’t load the growth numbers.');
    expect(byTestId('growth-height-at-18')).toHaveTextContent('163');
    await userEvent.click(within(toast).getByRole('button', { name: 'Retry' }));
    expect(refresh).toHaveBeenCalledTimes(1);
    await userEvent.click(within(toast).getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('an error before any data: the message and Retry in place of the page', async () => {
    const refresh = vi.fn(() => Promise.resolve());
    renderPage(avaSource({ refresh, loadHistory: () => Promise.reject(new Error('down')) }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Couldn’t load the growth numbers.');
    await userEvent.click(within(alert).getByRole('button', { name: 'Retry' }));
    expect(refresh).toHaveBeenCalled();
  });
});

describe('G6\'s sample flags', () => {
  it('render the "Sample" tag and the hatched style', () => {
    const data = { ...buildGrowthData({ athleteId: 'g', athlete: MIA, latest: {}, metrics: { bmi: 17.1, bmi_at_18: 21, height_at_18: 165 }, history: MIA_HISTORY, remeasureAfterDays: null, today: TODAY })!, sample: { bmi: true, bmiAt18: true, velocity: true } };
    render(<I18nextProvider i18n={i18nForTests}><GrowthView data={data} layout="desktop" /></I18nextProvider>);
    for (const id of ['growth-velocity', 'growth-bmi-today', 'growth-bmi-at-18']) {
      const el = byTestId(id);
      expect(within(el).getByText('Sample')).toBeInTheDocument();
      expect(el.className).toMatch(/--sample/);
      expect(el).toHaveTextContent('Create a free account to see your athlete’s own.');
    }
    expect(within(byTestId('growth-height-at-18')).queryByText('Sample')).toBeNull();
    // A read-only view (no handlers) draws no add buttons.
    expect(screen.queryByRole('button', { name: 'Add today’s height' })).toBeNull();
  });
});

describe('only the current athlete', () => {
  it('every call and the slip use the source\'s athlete id; a switch follows the tab', async () => {
    const avaHistory = vi.fn(() => Promise.resolve(AVA_HISTORY));
    const miaHistory = vi.fn(() => Promise.resolve(MIA_HISTORY));
    const view = renderPage(avaSource({ loadHistory: avaHistory }));
    await ready();
    await userEvent.click(within(screen.getByRole('banner')).getByRole('button', { name: 'Add today’s height' }));
    view.setSource(miaSource({ loadHistory: miaHistory }));
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Mia’s growth'));
    await userEvent.click(within(screen.getByRole('banner')).getByRole('button', { name: 'Add today’s height' }));
    expect(slip.open.mock.calls.map(([r]) => (r as { athleteId: string }).athleteId)).toEqual(['ava-id', 'mia-id']);
    expect(avaHistory).toHaveBeenCalledTimes(1);
    expect(miaHistory).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('135.2 cm')).toBeNull();
    expect(AVA.id).toBe('ava-id');
  });
});

describe('copy', () => {
  it('the static English file has every growth.page key, with the same words as the code', async () => {
    const { GROWTH_TEXT } = await import('../growthCopy');
    const en = (await import('../../../../public/locales/en/translate.json')).default as { growth: { page: Record<string, string> } };
    expect(en.growth.page).toEqual({ ...GROWTH_TEXT });
  });
});
