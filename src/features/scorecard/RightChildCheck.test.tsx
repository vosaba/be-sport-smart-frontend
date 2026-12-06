import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Athlete, AthleteSource, HistoryRow, LatestValue } from '../../domain/athlete';
import { resetClock, setClock } from '../../domain/clock';
import { AthleteSourceProvider } from '../../stores/athleteSource';
import { useAthleteStore } from '../../stores/AthleteStore';
import { useMeasuresStore } from '../../stores/MeasuresStore';
import i18nForTests from '../../test/i18nForTests';
import { makeAthleteSource } from '../../test/makeAthleteSource';

import { AVA, AVA_LATEST, DESIGN_MEASURES, MIA, MIA_LATEST, NOAH, NOAH_LATEST, results, TODAY } from './__fixtures__/designStates';
import { EntrySlipHost } from './EntrySlipHost';
import { openEntrySlip, resetEntrySlip } from './entrySlipStore';
import { MEASURE } from './events';
import { resetPendingStamps } from './pendingStampsStore';
import { ScorecardPage } from './ScorecardPage';

// G1-C6: "Right child?" before a stamp saves (C2's rule, the design's detail "“Right child?” in the tray"). Design
// fixtures, fixed clock (5 Dec 2026); Mia's last height is 148 cm on 12 Sep.

vi.mock('../../i18', () => import('../../test/i18nForTests'));
vi.mock('../../pages/EvaluationDashboard', () => ({ default: () => <div>EvaluationDashboard</div> }));
vi.mock('../../helpers/evaluationErrorHelpers', () => ({ notifyEvaluationFailed: vi.fn() }));

const saved = (latest: Record<string, LatestValue>) => Promise.resolve({ latest, results: results() });

function source(over: Partial<AthleteSource> = {}): AthleteSource {
  return makeAthleteSource({
    athleteId: MIA.id, athlete: MIA, latest: MIA_LATEST, results: results(),
    save: vi.fn(() => saved(MIA_LATEST)),
    ...over,
  });
}

function setPhone(phone: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: phone, media: query, onchange: null,
    addListener: () => undefined, removeListener: () => undefined,
    addEventListener: () => undefined, removeEventListener: () => undefined, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

/** The shell's tab row as far as the check needs it: Mia raised, Leo and Ava to switch to, Family last. */
function Tabs() {
  return (
    <nav className="shell-tabs" aria-label="Athletes and family">
      <a className="vh-atab" href="/scorecard?a=leo-id">Leo, 14</a>
      <a className="vh-atab vh-atab--on" aria-current="true" href="/scorecard?a=mia-id">Mia, 11</a>
      <a className="vh-atab vh-atab--fam" href="/family">Family</a>
    </nav>
  );
}

function Frame({ src, children }: { src: AthleteSource; children: ReactNode }) {
  return (
    <I18nextProvider i18n={i18nForTests}>
      <MemoryRouter initialEntries={['/scorecard']}>
        <AthleteSourceProvider source={src}><Tabs />{children}<EntrySlipHost /></AthleteSourceProvider>
      </MemoryRouter>
    </I18nextProvider>
  );
}

const athletes = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `a${i}` })) as Athlete[];
const user = () => userEvent.setup();
const slip = (name = 'Entry slip: Mia, Height') => screen.getByRole('group', { name });

async function stamp(src: AthleteSource, box: string, value: string, slipName?: string) {
  const u = user();
  render(<Frame src={src}><ScorecardPage /></Frame>);
  await u.click(screen.getByRole('button', { name: box }));
  const s = slip(slipName);
  const input = within(s).getByRole('textbox', { name: /^Value in / });
  // A box stamped today opens with that value: replace it.
  await u.clear(input);
  await u.type(input, value);
  await u.click(within(s).getByRole('button', { name: 'Stamp it' }));
  return { u, s };
}

beforeEach(() => {
  localStorage.clear();
  setClock(() => new Date(2026, 11, 5, 12));
  setPhone(false);
  useMeasuresStore.setState({ status: 'ready', measures: DESIGN_MEASURES, error: null });
  // Three athletes: "No, switch athlete".
  useAthleteStore.setState({ athletes: athletes(3) });
});
afterEach(() => {
  cleanup();
  resetEntrySlip();
  resetPendingStamps();
  resetClock();
  useMeasuresStore.getState().reset();
  useAthleteStore.getState().reset();
  vi.restoreAllMocks();
});

describe('the design case: 136 for Mia’s height (last 148)', () => {
  it('shows the check in the tray’s third column with the design’s sentence; Stamp it is disabled; nothing saved yet', async () => {
    const src = source();
    const { s } = await stamp(src, 'Height, 148 cm, stamped', '136');
    const check = await within(s).findByRole('alert');
    expect(check).toHaveTextContent('Right child?');
    expect(check).toHaveTextContent('Mia’s last height was 148 cm. 136 cm is 12 cm less, and kids don’t shrink. Is this box for Mia?');
    expect(check.closest('.es-aside')).not.toBeNull();
    expect(check).toHaveFocus();
    expect(within(s).getByRole('button', { name: 'Stamp it' })).toBeDisabled();
    expect(within(check).getByRole('button', { name: 'Yes, stamp it for Mia' })).toBeInTheDocument();
    expect(within(check).getByRole('button', { name: 'No, switch athlete' })).toBeInTheDocument();
    expect(src.save).not.toHaveBeenCalled();
  });

  it('"Yes, stamp it for Mia" saves 136', async () => {
    const src = source();
    const { u, s } = await stamp(src, 'Height, 148 cm, stamped', '136');
    await u.click(await within(s).findByRole('button', { name: 'Yes, stamp it for Mia' }));
    expect(src.save).toHaveBeenCalledTimes(1);
    expect(src.save).toHaveBeenCalledWith([{ measure: MEASURE.height, value: '136', measuredOn: TODAY }]);
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Entry slip: Mia, Height' })).toBeNull());
  });

  it('"No, switch athlete" saves nothing, closes the slip and puts focus on the athlete tabs', async () => {
    const src = source();
    const u = user();
    render(<Frame src={src}><ScorecardPage /></Frame>);
    let promise: Promise<{ saved: boolean }> = Promise.resolve({ saved: true });
    await u.click(screen.getByRole('button', { name: 'Height, 148 cm, stamped' }));
    // The page opened it; reopen through the contract to watch the promise.
    act(() => { promise = openEntrySlip({ athleteId: MIA.id, measure: MEASURE.height }); });
    await u.type(within(slip()).getByRole('textbox', { name: 'Value in cm' }), '136');
    await u.click(within(slip()).getByRole('button', { name: 'Stamp it' }));
    await u.click(await within(slip()).findByRole('button', { name: 'No, switch athlete' }));
    await expect(promise).resolves.toEqual({ saved: false });
    expect(screen.queryByRole('group', { name: 'Entry slip: Mia, Height' })).toBeNull();
    expect(src.save).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByRole('link', { name: 'Leo, 14' })).toHaveFocus());
  });

  it('with one athlete the second button reads "No, close the slip"; it closes and focus returns to the box', async () => {
    useAthleteStore.setState({ athletes: athletes(1) });
    const src = source();
    const { u, s } = await stamp(src, 'Height, 148 cm, stamped', '136');
    expect(within(s).queryByRole('button', { name: 'No, switch athlete' })).toBeNull();
    await u.click(await within(s).findByRole('button', { name: 'No, close the slip' }));
    expect(screen.queryByRole('group', { name: 'Entry slip: Mia, Height' })).toBeNull();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Height, 148 cm, stamped' })).toHaveFocus());
    expect(src.save).not.toHaveBeenCalled();
  });

  it('a guest card reads "No, close the slip" too, and is checked against its latest value', async () => {
    const src = source({ kind: 'guest', loadHistory: vi.fn(() => Promise.resolve([])) });
    const { s } = await stamp(src, 'Height, 148 cm, stamped', '136');
    expect(await within(s).findByRole('button', { name: 'No, close the slip' })).toBeInTheDocument();
    expect(src.loadHistory).not.toHaveBeenCalled();
  });

  it('149 saves directly, without the check', async () => {
    const src = source();
    await stamp(src, 'Height, 148 cm, stamped', '149');
    await waitFor(() => expect(src.save).toHaveBeenCalledWith([{ measure: MEASURE.height, value: '149', measuredOn: TODAY }]));
    expect(screen.queryByText('Right child?')).toBeNull();
  });

  it('editing the value hides the check; Stamp it works again', async () => {
    const src = source();
    const { u, s } = await stamp(src, 'Height, 148 cm, stamped', '136');
    await within(s).findByRole('alert');
    const input = within(s).getByRole('textbox', { name: 'Value in cm' });
    await u.clear(input);
    await u.type(input, '149');
    expect(within(s).queryByRole('alert')).toBeNull();
    await u.click(within(s).getByRole('button', { name: 'Stamp it' }));
    await waitFor(() => expect(src.save).toHaveBeenCalledWith([{ measure: MEASURE.height, value: '149', measuredOn: TODAY }]));
  });

  it('Not sure still saves straight away while the check shows (a notation is no wrong-child risk)', async () => {
    const src = source();
    const { u, s } = await stamp(src, 'Height, 148 cm, stamped', '136');
    await within(s).findByRole('alert');
    await u.click(within(s).getByRole('button', { name: 'Not sure' }));
    expect(src.save).toHaveBeenCalledWith([{ measure: MEASURE.height, notation: 'NotSure', measuredOn: TODAY }]);
  });
});

describe('each verdict, with C2’s copy', () => {
  it.each([
    ['tooFast', source(), 'Height, 148 cm, stamped', '156', 'Entry slip: Mia, Height',
      'Mia’s last height was 148 cm on 12 Sep. 156 cm is 8 cm more since then. Is this box for Mia?'],
    ['bigChange', source(), 'Weight, 38 kg, stamped', '45', 'Entry slip: Mia, Weight',
      'Mia’s last weight was 38 kg on 12 Sep. 45 kg is a big change since then. Is this box for Mia?'],
    ['wingVsHeight', source({ athleteId: AVA.id, athlete: AVA, latest: AVA_LATEST }), 'Wing span, marked not sure', '160', 'Entry slip: Ava, Wing span',
      'Ava’s height is 135.2 cm. A wing span of 160 cm is 24.8 cm away from it. Is this box for Ava?'],
    ['outsideAgeRange', source({ athleteId: NOAH.id, athlete: NOAH, latest: NOAH_LATEST }), 'Height, empty', '140', 'Entry slip: Noah, Height',
      '140 cm is unusual for a 6-year-old. Is this box for Noah?'],
  ] as const)('%s', async (_kind, src, box, value, slipName, text) => {
    const { s } = await stamp(src, box, value, slipName);
    expect(await within(s).findByRole('alert')).toHaveTextContent(text);
    expect(src.save).not.toHaveBeenCalled();
  });

  it('resting pulse is never checked', async () => {
    const src = source();
    await stamp(src, 'Resting pulse, 78 bpm, stamped', '200', 'Entry slip: Mia, Resting pulse');
    await waitFor(() => expect(src.save).toHaveBeenCalled());
  });
});

describe('the value it is checked against', () => {
  it('the latest row is that day’s: the newest earlier value comes from the history', async () => {
    const latest = { ...MIA_LATEST, [MEASURE.height]: { ...MIA_LATEST[MEASURE.height], value: '149', measuredOn: TODAY } };
    const history: HistoryRow[] = [
      { measure: MEASURE.height, value: '140', notation: null, measuredOn: '2026-06-01', source: 'Home', createdAt: '2026-06-01T10:00:00Z' },
      { measure: MEASURE.height, value: '148', notation: null, measuredOn: '2026-09-12', source: 'Home', createdAt: '2026-09-12T10:00:00Z' },
      { measure: MEASURE.height, value: '149', notation: null, measuredOn: TODAY, source: 'Home', createdAt: '2026-12-05T10:00:00Z' },
      { measure: MEASURE.weight, value: '38', notation: null, measuredOn: '2026-11-01', source: 'Home', createdAt: '2026-11-01T10:00:00Z' },
    ];
    const src = source({ latest, loadHistory: vi.fn(() => Promise.resolve(history)) });
    const { s } = await stamp(src, 'Height, 149 cm, stamped', '136');
    expect(await within(s).findByRole('alert')).toHaveTextContent('Mia’s last height was 148 cm. 136 cm is 12 cm less');
    expect(src.loadHistory).toHaveBeenCalled();
  });

  it('history that can’t load (offline): only the age table applies, so 136 saves', async () => {
    const latest = { ...MIA_LATEST, [MEASURE.height]: { ...MIA_LATEST[MEASURE.height], value: '149', measuredOn: TODAY } };
    const src = source({ latest, loadHistory: vi.fn(() => Promise.reject(new Error('offline'))) });
    await stamp(src, 'Height, 149 cm, stamped', '136');
    await waitFor(() => expect(src.save).toHaveBeenCalled());
  });
});

describe('phone (below 600 px)', () => {
  beforeEach(() => setPhone(true));

  it('the check sits above the actions in the sheet', async () => {
    const src = source();
    const { s } = await stamp(src, 'Height, 148 cm, stamped', '136');
    const check = await within(s).findByRole('alert');
    const actions = within(s).getByRole('button', { name: 'Stamp it' }).closest('.es-acts')!;
    expect(check.compareDocumentPosition(actions) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(check.closest('form')).not.toBeNull();
    expect(within(s).getByRole('button', { name: 'Stamp it' })).toBeDisabled();
  });
});
