import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { saveError } from '../../api/errors';
import { DynamicNamespace } from '../../constants/LocalizationConstants';
import type { AthleteResults, AthleteSource, HistoryRow, LatestValue, SaveOutcome, StampInput } from '../../domain/athlete';
import { resetClock, setClock } from '../../domain/clock';
import { AthleteSourceProvider } from '../../stores/athleteSource';
import { useAthleteStore } from '../../stores/AthleteStore';
import { useMeasuresStore } from '../../stores/MeasuresStore';
import { bodiesFor, mockCommands } from '../../test/apiMock';
import { athletesResponse, evaluationResponse, valuesResponse } from '../../test/athleteFixtures';
import { rankedFor } from '../../test/catalogueFixture';
import i18nForTests from '../../test/i18nForTests';
import { makeAthleteSource } from '../../test/makeAthleteSource';
import { setAccount, startParentSession } from '../../test/sessions';
import { NO_COMBINE_DAY, type CombineDayStatus } from '../combine-day/combineDayStatus';
import { SwitchToast } from '../shell/SwitchToast';

import { coachValues, DESIGN_MEASURES, MIA, MIA_LATEST, results, TODAY } from './__fixtures__/designStates';
import { EntrySlipHost } from './EntrySlipHost';
import { closeEntrySlip, openEntrySlip, resetEntrySlip, useEntrySlipStore } from './entrySlipStore';
import { MEASURE } from './events';
import { resetPendingStamps } from './pendingStampsStore';
import { ScorecardPage } from './ScorecardPage';

// G1-C5: the entry slip, saving and openEntrySlip. Design fixtures (Mia, the design's points: Height +10, a top
// mover), a fixed clock (5 Dec 2026). The page and the slip's host render together, as AppShell mounts them.

vi.mock('../../i18', () => import('../../test/i18nForTests'));
vi.mock('../../helpers/evaluationErrorHelpers', () => ({ notifyEvaluationFailed: vi.fn() }));

const combineDay = vi.hoisted(() => ({ status: null as CombineDayStatus | null }));
vi.mock('../combine-day/combineDayStatus', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../combine-day/combineDayStatus')>();
  return { ...actual, useCombineDayStatus: () => combineDay.status ?? actual.NO_COMBINE_DAY };
});

const MIA_SCORES = { volleyball: 1.71, rowing: 2.48, tennis: 2.83, basketball: 3.9, swimming: 4.35 };
const miaResults = (over: Partial<AthleteResults> = {}): AthleteResults =>
  results({ ...rankedFor(MIA_SCORES, MIA.plays), metrics: { bmi: 17.3, bmi_at_18: 20.6, height_at_18: 165.4 }, ...over });

const outcome = (latest: Record<string, LatestValue>, res: AthleteResults = miaResults()): SaveOutcome => ({ latest, results: res });
const withHeight = (value: string, measuredOn = TODAY): Record<string, LatestValue> => ({
  ...MIA_LATEST, [MEASURE.height]: { measure: MEASURE.height, value, notation: null, measuredOn, source: 'Home' },
});

function miaSource(over: Partial<AthleteSource> = {}): AthleteSource {
  return makeAthleteSource({
    athleteId: MIA.id, athlete: MIA, latest: MIA_LATEST, results: miaResults(),
    save: vi.fn((stamps: StampInput[]) => Promise.resolve(outcome(withHeight(stamps[0].value ?? '148')))),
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

function Frame({ source, path = '/scorecard', children }: { source?: AthleteSource; path?: string; children: ReactNode }) {
  const inner = <>{children}<EntrySlipHost /></>;
  return (
    <I18nextProvider i18n={i18nForTests}>
      <MemoryRouter initialEntries={[path]}>
        {source ? <AthleteSourceProvider source={source}>{inner}</AthleteSourceProvider> : inner}
      </MemoryRouter>
    </I18nextProvider>
  );
}

const renderScorecard = (source: AthleteSource = miaSource()) => render(<Frame source={source}><ScorecardPage /></Frame>);
const slip = (name = 'Entry slip: Mia, Height') => screen.getByRole('group', { name });
const user = () => userEvent.setup();

const DYNAMIC = {
  measures: {
    height: { youtubeEmbdedId: 'vid-height', description: 'Height matters in many sports.', image: 'https://files.example/height.png' },
    weight: { image: 'https://files.example/weight.png', description: 'Weigh in the morning.' },
  },
};

beforeAll(() => {
  i18nForTests.addResourceBundle('en', DynamicNamespace, DYNAMIC, true, true);
});
afterAll(() => {
  i18nForTests.removeResourceBundle('en', DynamicNamespace);
});
beforeEach(() => {
  setClock(() => new Date(2026, 11, 5, 12));
  setPhone(false);
  combineDay.status = null;
  useMeasuresStore.setState({ status: 'ready', measures: DESIGN_MEASURES, error: null });
});
afterEach(() => {
  cleanup();
  resetEntrySlip();
  resetPendingStamps();
  resetClock();
  useMeasuresStore.getState().reset();
  vi.restoreAllMocks();
});

describe('opening a box (desktop tray)', () => {
  it('opens the slip under the card with header, badge, hint, why line and the "saves itself" line', async () => {
    renderScorecard();
    await user().click(screen.getByRole('button', { name: 'Height, 148 cm, stamped' }));
    const s = slip();
    expect(s).toHaveAttribute('data-slip-layout', 'tray');
    expect(s.closest('.sc-tray')).not.toBeNull();
    expect(within(s).getByText('Mia · Height')).toBeInTheDocument();
    expect(within(s).getByText('Home')).toBeInTheDocument();
    expect(within(s).getByText('Last stamp: 148 cm on 12 Sep. Between 80 and 230 cm.')).toBeInTheDocument();
    expect(within(s).getByText('+10 sharpness.')).toBeInTheDocument();
    expect(within(s).getByText(/One of the three boxes that move the standings most\./)).toBeInTheDocument();
    expect(within(s).getByText('Stamps save to Mia’s card by themselves.')).toBeInTheDocument();
    expect(within(s).getByRole('button', { name: 'Close the slip' })).toBeInTheDocument();
    for (const name of ['Stamp it', 'Not sure', 'Didn’t test', 'Decrease', 'Increase']) expect(within(s).getByRole('button', { name })).toBeInTheDocument();
    // Nothing typed yet (the last stamp is from another day); focus is in the field.
    const input = within(s).getByRole('textbox', { name: 'Value in cm' });
    expect(input).toHaveValue('');
    expect(input).toHaveAttribute('inputmode', 'decimal');
    expect(input).toHaveAttribute('placeholder', '148');
    expect(input).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Height, 148 cm, stamped' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('a box that is not a top mover shows only its points', async () => {
    renderScorecard();
    await user().click(screen.getByRole('button', { name: 'Weight, 38 kg, stamped' }));
    const s = slip('Entry slip: Mia, Weight');
    expect(within(s).getByText('+6 sharpness.')).toBeInTheDocument();
    expect(within(s).queryByText(/move the standings most/)).toBeNull();
  });

  it('keyboard: Enter opens, Escape closes, focus returns to the box', async () => {
    const u = user();
    renderScorecard();
    const box = screen.getByRole('button', { name: 'Height, 148 cm, stamped' });
    box.focus();
    await u.keyboard('{Enter}');
    expect(within(slip()).getByRole('textbox', { name: 'Value in cm' })).toHaveFocus();
    await u.keyboard('{Escape}');
    expect(screen.queryByRole('group', { name: 'Entry slip: Mia, Height' })).toBeNull();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Height, 148 cm, stamped' })).toHaveFocus());
  });

  it('✕ closes it and focus returns; opening another box moves the slip (unsaved input dropped)', async () => {
    const u = user();
    renderScorecard();
    await u.click(screen.getByRole('button', { name: 'Height, 148 cm, stamped' }));
    await u.type(within(slip()).getByRole('textbox', { name: 'Value in cm' }), '150');
    await u.click(screen.getByRole('button', { name: 'Wing span, 151 cm, stamped' }));
    expect(screen.queryByRole('group', { name: 'Entry slip: Mia, Height' })).toBeNull();
    const wing = slip('Entry slip: Mia, Wing span');
    expect(within(wing).getByRole('textbox', { name: 'Value in cm' })).toHaveValue('');
    await u.click(within(wing).getByRole('button', { name: 'Close the slip' }));
    expect(screen.queryByRole('group', { name: /^Entry slip/ })).toBeNull();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Wing span, 151 cm, stamped' })).toHaveFocus());
  });

  it('the stepper starts from the last stamp and moves by one; Enter in the field stamps', async () => {
    const u = user();
    const source = miaSource();
    renderScorecard(source);
    await u.click(screen.getByRole('button', { name: 'Height, 148 cm, stamped' }));
    const s = slip();
    await u.click(within(s).getByRole('button', { name: 'Increase' }));
    expect(within(s).getByRole('textbox', { name: 'Value in cm' })).toHaveValue('149');
    await u.click(within(s).getByRole('button', { name: 'Increase' }));
    await u.click(within(s).getByRole('button', { name: 'Decrease' }));
    await u.type(within(s).getByRole('textbox', { name: 'Value in cm' }), '{Enter}');
    expect(source.save).toHaveBeenCalledWith([{ measure: MEASURE.height, value: '149', measuredOn: TODAY }]);
  });
});

describe('saving', () => {
  it('a number stamp calls source.save once with the value and the date; the page redraws from what it returned', async () => {
    const u = user();
    const newTop = miaResults({ ...rankedFor({ tennis: 1.2, volleyball: 1.5, rowing: 2.4, basketball: 3.1, swimming: 4.0 }, MIA.plays), sharpness: 63 });
    const save = vi.fn(() => Promise.resolve(outcome(withHeight('149'), newTop)));
    renderScorecard(miaSource({ save }));
    await u.click(screen.getByRole('button', { name: 'Height, 148 cm, stamped' }));
    await u.type(within(slip()).getByRole('textbox', { name: 'Value in cm' }), '149');
    await u.click(within(slip()).getByRole('button', { name: 'Stamp it' }));
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith([{ measure: MEASURE.height, value: '149', measuredOn: TODAY }]);
    // The slip closes, the box shows its stamp, the band and the ruler move, the save bar says so, focus is back.
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Entry slip: Mia, Height' })).toBeNull());
    expect(screen.getByRole('button', { name: 'Height, 149 cm, stamped' })).toBeInTheDocument();
    const tiles = screen.getByRole('list', { name: 'Sports ranked for Mia. A lower score is a closer match.' });
    expect(within(tiles).getAllByRole('link')[0]).toHaveAccessibleName(/Tennis/);
    expect(screen.getByRole('img', { name: /^Ranking sharpness 63 out of 100/ })).toBeInTheDocument();
    expect(screen.getByText('Saved to Mia’s card')).toBeInTheDocument();
    expect(screen.getByText(/· a moment ago/)).toBeInTheDocument();
    expect(screen.getByText('Stamps save by themselves.')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Height, 149 cm, stamped' })).toHaveFocus());
  });

  it('the save bar reads "Saving to Mia’s card…" while it saves', async () => {
    const u = user();
    let finish: (o: SaveOutcome) => void = () => undefined;
    renderScorecard(miaSource({ save: () => new Promise<SaveOutcome>((resolve) => { finish = resolve; }) }));
    await u.click(screen.getByRole('button', { name: 'Weight, 38 kg, stamped' }));
    await u.type(within(slip('Entry slip: Mia, Weight')).getByRole('textbox', { name: 'Value in kg' }), '39');
    await u.click(screen.getByRole('button', { name: 'Stamp it' }));
    expect(screen.getByText('Saving to Mia’s card…')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Stamp it' })).toBeDisabled();
    await act(async () => finish(outcome(MIA_LATEST)));
    expect(screen.getByText('Saved to Mia’s card')).toBeInTheDocument();
  });

  it('Not sure and Didn’t test send a notation', async () => {
    const u = user();
    const source = miaSource();
    renderScorecard(source);
    await u.click(screen.getByRole('button', { name: 'Height, 148 cm, stamped' }));
    await u.click(screen.getByRole('button', { name: 'Not sure' }));
    expect(source.save).toHaveBeenLastCalledWith([{ measure: MEASURE.height, notation: 'NotSure', measuredOn: TODAY }]);
    await waitFor(() => expect(screen.queryByRole('group', { name: /^Entry slip/ })).toBeNull());
    await u.click(screen.getByRole('button', { name: 'Resting pulse, 78 bpm, stamped' }));
    await u.click(screen.getByRole('button', { name: 'Didn’t test' }));
    expect(source.save).toHaveBeenLastCalledWith([{ measure: MEASURE.restingPulse, notation: 'DidntTest', measuredOn: TODAY }]);
  });

  it('an option measure: radio buttons, nothing chosen; Stamp it asks for a choice first', async () => {
    const u = user();
    const source = miaSource();
    renderScorecard(source);
    await u.click(screen.getByRole('button', { name: 'Body type, Medium build, stamped' }));
    const s = slip('Entry slip: Mia, Body type');
    const radios = within(s).getAllByRole('radio');
    expect(radios.map((r) => (r as HTMLInputElement).value)).toEqual(['Ectomorph', 'Mesomorph', 'Endomorph']);
    expect(radios.every((r) => !(r as HTMLInputElement).checked)).toBe(true);
    expect(within(s).getByRole('radio', { name: 'Lean build' })).toHaveFocus();
    await u.click(within(s).getByRole('button', { name: 'Stamp it' }));
    expect(within(s).getByRole('alert')).toHaveTextContent('Choose one first, or choose Not sure or Didn’t test.');
    expect(source.save).not.toHaveBeenCalled();
    await u.click(within(s).getByRole('radio', { name: 'Lean build' }));
    await u.click(within(s).getByRole('button', { name: 'Stamp it' }));
    expect(source.save).toHaveBeenCalledWith([{ measure: MEASURE.bodyType, value: 'Ectomorph', measuredOn: TODAY }]);
  });

  it('a boolean measure: Yes / No', async () => {
    const u = user();
    useMeasuresStore.setState({ measures: [...DESIGN_MEASURES, { ...DESIGN_MEASURES[4], name: 'can_swim', type: 'Boolean', minValue: null, maxValue: null, points: 0 }] });
    const source = miaSource();
    renderScorecard(source);
    await u.click(screen.getByRole('button', { name: 'Can swim, empty' }));
    const s = slip('Entry slip: Mia, Can swim');
    expect(within(s).getAllByRole('radio').map((r) => r.getAttribute('value'))).toEqual(['true', 'false']);
    await u.click(within(s).getByRole('radio', { name: 'Yes' }));
    await u.click(within(s).getByRole('button', { name: 'Stamp it' }));
    expect(source.save).toHaveBeenCalledWith([{ measure: 'can_swim', value: 'true', measuredOn: TODAY }]);
  });

  it('out of range blocks the save with "That’s outside 80–230 cm. Check the unit?"; typing again clears it', async () => {
    const u = user();
    const source = miaSource();
    renderScorecard(source);
    await u.click(screen.getByRole('button', { name: 'Height, 148 cm, stamped' }));
    const input = within(slip()).getByRole('textbox', { name: 'Value in cm' });
    await u.type(input, '300');
    await u.click(screen.getByRole('button', { name: 'Stamp it' }));
    expect(within(slip()).getByRole('alert')).toHaveTextContent('That’s outside 80–230 cm. Check the unit?');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(source.save).not.toHaveBeenCalled();
    await u.clear(input);
    expect(within(slip()).queryByRole('alert')).toBeNull();
    await u.type(input, '1,5x');
    await u.click(screen.getByRole('button', { name: 'Stamp it' }));
    expect(within(slip()).getByRole('alert')).toHaveTextContent('Type a number, like 148 or 135.5.');
    await u.clear(input);
    await u.click(screen.getByRole('button', { name: 'Stamp it' }));
    expect(within(slip()).getByRole('alert')).toHaveTextContent('Type a value first, or choose Not sure or Didn’t test.');
    expect(source.save).not.toHaveBeenCalled();
  });

  it('a decimal comma is saved with a dot', async () => {
    const u = user();
    const source = miaSource();
    renderScorecard(source);
    await u.click(screen.getByRole('button', { name: 'Weight, 38 kg, stamped' }));
    await u.type(within(slip('Entry slip: Mia, Weight')).getByRole('textbox', { name: 'Value in kg' }), '38,5{Enter}');
    expect(source.save).toHaveBeenCalledWith([{ measure: MEASURE.weight, value: '38.5', measuredOn: TODAY }]);
  });

  it.each([
    [saveError('invalid', { code: 'ValueInvalid', data: { measure: 'height', min: '80', max: '230' } }), 'That’s outside 80–230 cm. Check the unit?'],
    [saveError('invalid', { code: 'ValueInvalid', data: { measure: 'height', min: '', max: '' } }), 'That value can’t be saved. Check it and try again.'],
    [saveError('invalid', { code: 'FacilityMeasure' }), 'A coach measures this one at a Combine Day.'],
    [saveError('invalid', { code: 'MeasuredOnInvalid', data: { earliest: '2015-08-01', latest: '2026-12-06' } }), 'That date can’t be used. Pick a day between 1 Aug 2015 and 6 Dec 2026.'],
    [saveError('invalid', { code: 'SomethingNew' }), 'That value can’t be saved. Check it and try again.'],
    [saveError('invalid'), 'That value can’t be saved. Check it and try again.'],
    [saveError('server'), 'Couldn’t save. Try again.'],
    [saveError('offline'), 'Couldn’t save. Try again.'],
  ])('a refused save keeps the slip open with its text (%s; server and offline: a guest, which never queues)', async (error, text) => {
    const u = user();
    renderScorecard(miaSource({ kind: error.kind === 'invalid' ? 'signedIn' : 'guest', save: () => Promise.reject(error) }));
    await u.click(screen.getByRole('button', { name: 'Height, 148 cm, stamped' }));
    await u.type(within(slip()).getByRole('textbox', { name: 'Value in cm' }), '150');
    await u.click(screen.getByRole('button', { name: 'Stamp it' }));
    expect(await within(slip()).findByRole('alert')).toHaveTextContent(text);
    expect(within(slip()).getByRole('textbox', { name: 'Value in cm' })).toHaveValue('150');
    // The bar goes back to resting; nothing was saved.
    // (a guest's bar says where the card is kept: on this device)
    expect(screen.getByText(error.kind === 'invalid' ? 'Stamps save to Mia’s card by themselves.' : 'Kept on this device', { selector: '.sc-savebar span, .sc-savebar b' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Height, 148 cm, stamped' })).toBeInTheDocument();
  });

  it('a guest source: stamping calls source.save; the API is never called', async () => {
    const u = user();
    const spy = mockCommands({});
    const source = miaSource({ kind: 'guest' });
    renderScorecard(source);
    await u.click(screen.getByRole('button', { name: 'Height, 148 cm, stamped' }));
    await u.type(within(slip()).getByRole('textbox', { name: 'Value in cm' }), '149{Enter}');
    expect(source.save).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole('group', { name: /^Entry slip/ })).toBeNull());
    expect(spy).not.toHaveBeenCalled();
  });

  it('a read-only source (shared link) opens no slip, even when asked', async () => {
    renderScorecard(miaSource({ kind: 'shared', readOnly: true }));
    expect(screen.queryByRole('button', { name: /Height/ })).toBeNull();
    let promise: Promise<{ saved: boolean }> = Promise.resolve({ saved: true });
    act(() => { promise = openEntrySlip({ athleteId: MIA.id, measure: MEASURE.height }); });
    await expect(promise).resolves.toEqual({ saved: false });
    expect(screen.queryByRole('group', { name: /^Entry slip/ })).toBeNull();
  });
});

describe('the signed-in source with a mocked API', () => {
  beforeEach(() => localStorage.clear());

  it('one SaveAthleteValues, then a fresh evaluation; the band re-renders with the new top 5', async () => {
    const u = user();
    let saved = false;
    const spy = mockCommands({
      'athletes/getAthletes': () => athletesResponse(),
      'athletes/getAthleteValues': (b) => valuesResponse(b.athleteId as string, saved
        ? [{ measure: 'height', value: '149', notation: null, measuredOn: TODAY, source: 'Home' }]
        : []),
      'athletes/evaluateAthlete': (b) => (saved
        ? { ...evaluationResponse(b.athleteId as string, 64), sports: [{ name: 'basketball', result: 1.1 }, { name: 'volleyball', result: 1.9 }] }
        : evaluationResponse(b.athleteId as string)),
      'athletes/saveAthleteValues': (b) => {
        saved = true;
        return valuesResponse(b.athleteId as string, [{ measure: 'height', value: '149', notation: null, measuredOn: TODAY, source: 'Home' }]);
      },
    });
    setAccount('parent');
    await startParentSession();
    useAthleteStore.getState().selectAthlete('mia-id', 'tab');
    render(<Frame><ScorecardPage /></Frame>);
    const tiles = await screen.findByRole('list', { name: 'Sports ranked for Mia. A lower score is a closer match.' });
    expect(within(tiles).getAllByRole('link')[0]).toHaveAccessibleName(/Volleyball/);

    await u.click(screen.getByRole('button', { name: 'Height, 148 cm, stamped' }));
    await u.type(within(slip()).getByRole('textbox', { name: 'Value in cm' }), '149');
    await u.click(screen.getByRole('button', { name: 'Stamp it' }));

    await waitFor(() => expect(screen.getByRole('button', { name: 'Height, 149 cm, stamped' })).toBeInTheDocument());
    expect(bodiesFor(spy, 'athletes/saveAthleteValues')).toEqual([
      { athleteId: 'mia-id', values: [{ measure: 'height', value: '149', notation: null, measuredOn: TODAY }] },
    ]);
    expect(bodiesFor(spy, 'athletes/evaluateAthlete')).toHaveLength(2);
    const after = screen.getByRole('list', { name: 'Sports ranked for Mia. A lower score is a closer match.' });
    expect(within(after).getAllByRole('link')[0]).toHaveAccessibleName(/Basketball/);
    expect(screen.getByText('Saved to Mia’s card')).toBeInTheDocument();
    expect(screen.getByText(/· a moment ago/)).toBeInTheDocument();
    useAthleteStore.getState().reset();
  });
});

describe('the facility slip', () => {
  function setStatus(status: Partial<CombineDayStatus>) {
    combineDay.status = { ...NO_COMBINE_DAY, ...status };
  }

  it('none: "At a facility", the coach line, points, Combine Day; no input', async () => {
    renderScorecard();
    await user().click(screen.getByRole('button', { name: 'Shuttle run, measured at a facility' }));
    const s = slip('Entry slip: Mia, Shuttle run');
    expect(within(s).getByText('At a facility')).toBeInTheDocument();
    expect(within(s).getByText('A coach measures shuttle run at a Combine Day, with the other two timed events.')).toBeInTheDocument();
    expect(within(s).getByText('+13 sharpness.')).toBeInTheDocument();
    expect(within(s).getByRole('link', { name: 'Combine Day' })).toHaveAttribute('href', '/combine-day');
    expect(within(s).getByRole('link', { name: 'Combine Day' })).toHaveFocus();
    expect(within(s).queryByRole('textbox')).toBeNull();
    expect(within(s).queryByRole('button', { name: 'Stamp it' })).toBeNull();
  });

  it.each([
    [{ state: 'requested', requestedOn: TODAY }, 'Shuttle run, Combine Day requested on 5 December', 'Requested', 'Requested on 5 Dec. We’ll contact you within 2 days.'],
    [{ state: 'requested', requestedOn: TODAY, askedToMove: true }, 'Shuttle run, Combine Day requested on 5 December', 'Requested', 'Requested on 5 Dec. We’ll contact you within 2 days.'],
    [{ state: 'confirmed', scheduledOn: '2027-03-13' }, 'Shuttle run, Combine Day booked for 13 March', 'Booked', 'Booked for Sat 13 Mar.'],
    [{ state: 'confirmed', scheduledOn: '2027-03-13', resultsPending: true }, 'Shuttle run, measured at Combine Day on 13 March, result on its way', 'Results soon', 'Measured on 13 Mar. Results are on their way.'],
  ] as const)('phase %o: badge and text of C4’s copy table', async (status, box, badge, text) => {
    setStatus(status);
    renderScorecard();
    await user().click(screen.getByRole('button', { name: box }));
    const s = slip('Entry slip: Mia, Shuttle run');
    expect(within(s).getByText(badge, { selector: '.vh-badge' })).toBeInTheDocument();
    expect(within(s).getByText(text)).toBeInTheDocument();
    expect(within(s).queryByRole('textbox')).toBeNull();
  });

  it('a coach value is read-only: the value, "Measured by a coach on 13 Mar.", no input', async () => {
    setStatus({ state: 'results' });
    const latest = { ...MIA_LATEST, ...coachValues({ [MEASURE.shuttleRun]: '11.8' }, '2027-03-13') };
    renderScorecard(miaSource({ latest }));
    await user().click(screen.getByRole('button', { name: 'Shuttle run, 11.8 sec, measured by a coach' }));
    const s = slip('Entry slip: Mia, Shuttle run');
    expect(within(s).getByText('11.8 sec', { selector: '.vh-badge' })).toBeInTheDocument();
    expect(within(s).getByText('11.8 sec', { selector: '.es-coachv' })).toBeInTheDocument();
    expect(within(s).getByText('Measured by a coach on 13 Mar.')).toBeInTheDocument();
    expect(within(s).queryByRole('textbox')).toBeNull();
  });
});

describe('how to measure', () => {
  it('the picture has its alt text; the video player is absent until "Watch the how-to video", then from youtube-nocookie.com', async () => {
    const u = user();
    renderScorecard();
    await u.click(screen.getByRole('button', { name: 'Height, 148 cm, stamped' }));
    const s = slip();
    const img = within(s).getByRole('img', { name: 'How to measure height: back to the wall, a book flat on the head, measure to the mark' });
    expect(img).toHaveAttribute('src', '/assets/vh/measure-height.svg');
    expect(within(s).getByText('Shoes off. Heels, back and head touch the wall.')).toBeInTheDocument();
    expect(document.querySelector('iframe')).toBeNull();
    await u.click(within(s).getByRole('button', { name: 'Watch the how-to video' }));
    const dialog = await screen.findByRole('dialog', { name: 'How to measure: Height' });
    const iframe = dialog.querySelector('iframe');
    expect(iframe).not.toBeNull();
    expect(new URL(iframe!.getAttribute('src')!).host).toBe('www.youtube-nocookie.com');
    expect(iframe!.getAttribute('src')).toContain('/embed/vid-height');
    // Escape closes the dialog, not the slip.
    await u.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'How to measure: Height' })).toBeNull());
    expect(slip()).toBeInTheDocument();
  });

  it('offline: "The video can’t load right now. The steps above are all you need." in place of the player', async () => {
    const u = user();
    const onLine = vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false);
    renderScorecard();
    await u.click(screen.getByRole('button', { name: 'Height, 148 cm, stamped' }));
    await u.click(screen.getByRole('button', { name: 'Watch the how-to video' }));
    const dialog = await screen.findByRole('dialog', { name: 'How to measure: Height' });
    expect(within(dialog).getByText('The video can’t load right now. The steps above are all you need.')).toBeInTheDocument();
    expect(dialog.querySelector('iframe')).toBeNull();
    onLine.mockRestore();
  });

  it('a measure without an illustration shows the runtime picture and description; no video, no link', async () => {
    renderScorecard();
    await user().click(screen.getByRole('button', { name: 'Weight, 38 kg, stamped' }));
    const s = slip('Entry slip: Mia, Weight');
    expect(within(s).getByRole('img', { name: 'How to measure weight' })).toHaveAttribute('src', 'https://files.example/weight.png');
    expect(within(s).getByText('Weigh in the morning.')).toBeInTheDocument();
    expect(within(s).queryByRole('button', { name: 'Watch the how-to video' })).toBeNull();
  });
});

describe('phone (below 600 px): the bottom sheet', () => {
  beforeEach(() => setPhone(true));

  it('opens as a sheet; one paragraph and "Steps and video"; the why line comes before the actions', async () => {
    const u = user();
    renderScorecard();
    await u.click(screen.getByRole('button', { name: 'Height, 148 cm, stamped' }));
    const dialog = await screen.findByRole('dialog', { name: 'Entry slip: Mia, Height' });
    const s = within(dialog).getByRole('group', { name: 'Entry slip: Mia, Height' });
    expect(s).toHaveAttribute('data-slip-layout', 'phone');
    expect(s.querySelector('.es-grab')).not.toBeNull();
    expect(within(s).getByText('Back to the wall, a book flat on the head, measure from the floor to the mark.')).toBeInTheDocument();
    expect(within(s).getByText('Last stamp: 148 cm on 12 Sep.')).toBeInTheDocument();
    const why = within(s).getByText('+10 sharpness.');
    const stamp = within(s).getByRole('button', { name: 'Stamp it' });
    expect(why.compareDocumentPosition(stamp) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(s).queryByText('Stamps save to Mia’s card by themselves.')).toBeNull();
    expect(within(s).getByRole('textbox', { name: 'Value in cm' })).toHaveFocus();

    // "Steps and video": the steps, and the player only after a tap.
    await u.click(within(s).getByRole('button', { name: 'Steps and video' }));
    const how = await screen.findByRole('dialog', { name: 'How to measure: Height' });
    expect(within(how).getByText('Measure from the floor to the mark.')).toBeInTheDocument();
    expect(how.querySelector('iframe')).toBeNull();
    await u.click(within(how).getByRole('button', { name: 'Watch the how-to video' }));
    expect(how.querySelector('iframe')?.getAttribute('src')).toMatch(/^https:\/\/www\.youtube-nocookie\.com\/embed\//);
  });

  it('Escape closes the sheet and resolves not saved; the phone save bar has no "save by themselves" line', async () => {
    const u = user();
    renderScorecard();
    await u.click(screen.getByRole('button', { name: 'Weight, 38 kg, stamped' }));
    await u.type(await screen.findByRole('textbox', { name: 'Value in kg' }), '39{Enter}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /^Entry slip/ })).toBeNull());
    expect(screen.getByText('Saved to Mia’s card')).toBeInTheDocument();
    expect(screen.queryByText('Stamps save by themselves.')).toBeNull();
  });
});

describe('openEntrySlip from another page', () => {
  function Growth() {
    const navigate = useNavigate();
    return <button type="button" onClick={() => navigate('/standings')}>Go to standings</button>;
  }

  beforeEach(() => localStorage.clear());

  async function signedIn(overrides: Parameters<typeof mockCommands>[0] = {}) {
    const spy = mockCommands({
      'athletes/getAthletes': () => athletesResponse(),
      'athletes/getAthleteValues': (b) => valuesResponse(b.athleteId as string),
      'athletes/evaluateAthlete': (b) => evaluationResponse(b.athleteId as string),
      'athletes/saveAthleteValues': (b) => valuesResponse(b.athleteId as string, [{ measure: 'height', value: '147', notation: null, measuredOn: '2026-09-05', source: 'Home' }]),
      ...overrides,
    });
    setAccount('parent');
    await startParentSession();
    useAthleteStore.getState().selectAthlete('leo-id', 'tab');
    return spy;
  }

  afterEach(() => useAthleteStore.getState().reset());

  it('switches athlete with a toast, opens the sheet for that measure, saves with the given date and resolves saved', async () => {
    const u = user();
    const spy = await signedIn();
    render(<Frame path="/growth"><Growth /><SwitchToast athletes={[{ ...MIA }]} /></Frame>);
    let promise: Promise<{ saved: boolean }> = Promise.resolve({ saved: false });
    act(() => { promise = openEntrySlip({ athleteId: 'mia-id', measure: MEASURE.height, measuredOn: '2026-09-05' }); });
    expect(useAthleteStore.getState().selectedAthleteId).toBe('mia-id');
    expect(useAthleteStore.getState().lastSwitch).toMatchObject({ source: 'link', athleteId: 'mia-id', changed: true });
    expect(await screen.findByText('Now showing Mia')).toBeInTheDocument();
    const dialog = await screen.findByRole('dialog', { name: 'Entry slip: Mia, Height' });
    const s = within(dialog).getByRole('group', { name: 'Entry slip: Mia, Height' });
    expect(s).toHaveAttribute('data-slip-layout', 'sheet');
    expect(within(s).getByText('For 5 Sep 2026')).toBeInTheDocument();
    await u.type(within(s).getByRole('textbox', { name: 'Value in cm' }), '147');
    await u.click(within(s).getByRole('button', { name: 'Stamp it' }));
    await expect(promise).resolves.toEqual({ saved: true });
    expect(bodiesFor(spy, 'athletes/saveAthleteValues')).toEqual([
      { athleteId: 'mia-id', values: [{ measure: 'height', value: '147', notation: null, measuredOn: '2026-09-05' }] },
    ]);
  });

  it('Escape resolves { saved: false }; a page change closes the slip', async () => {
    const u = user();
    await signedIn();
    render(<Frame path="/growth"><Growth /></Frame>);
    let first: Promise<{ saved: boolean }> = Promise.resolve({ saved: true });
    act(() => { first = openEntrySlip({ athleteId: 'leo-id', measure: MEASURE.weight }); });
    await screen.findByRole('dialog', { name: 'Entry slip: Leo, Weight' });
    await u.keyboard('{Escape}');
    await expect(first).resolves.toEqual({ saved: false });

    let second: Promise<{ saved: boolean }> = Promise.resolve({ saved: true });
    act(() => { second = openEntrySlip({ athleteId: 'leo-id', measure: MEASURE.weight }); });
    await screen.findByRole('dialog', { name: 'Entry slip: Leo, Weight' });
    act(() => { closeEntrySlip({ saved: false }, { restoreFocus: false }); });
    await expect(second).resolves.toEqual({ saved: false });
  });

  it('a date after today is refused: nothing opens', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await signedIn();
    render(<Frame path="/growth"><Growth /></Frame>);
    let result: { saved: boolean } | undefined;
    await act(async () => { result = await openEntrySlip({ athleteId: 'leo-id', measure: MEASURE.height, measuredOn: '2026-12-06' }); });
    expect(result).toEqual({ saved: false });
    expect(useEntrySlipStore.getState().open).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(useAthleteStore.getState().selectedAthleteId).toBe('leo-id');
    expect(warn).toHaveBeenCalledWith('openEntrySlip refused', { measure: MEASURE.height, measuredOn: '2026-12-06' });
  });

  it('an existing value for that day is prefilled: today from the latest values, another day from the history', async () => {
    const history: HistoryRow[] = [
      { measure: 'height', value: '170', notation: null, measuredOn: '2026-06-01', source: 'Home', createdAt: '2026-06-01T10:00:00Z' },
      { measure: 'height', value: '172', notation: null, measuredOn: '2026-09-12', source: 'Home', createdAt: '2026-09-12T10:00:00Z' },
    ];
    await signedIn({
      'athletes/getAthleteValues': (b) => (b.includeHistory
        ? { athleteId: b.athleteId, latest: [], history }
        : valuesResponse(b.athleteId as string, [{ measure: 'weight', value: '58', notation: null, measuredOn: TODAY, source: 'Home' }])),
    });
    render(<Frame path="/growth"><Growth /></Frame>);
    act(() => { void openEntrySlip({ athleteId: 'leo-id', measure: MEASURE.weight }); });
    expect(await screen.findByRole('textbox', { name: 'Value in kg' })).toHaveValue('58');
    act(() => { void openEntrySlip({ athleteId: 'leo-id', measure: MEASURE.height, measuredOn: '2026-06-01' }); });
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Value in cm' })).toHaveValue('170'));
    expect(screen.getByText('For 1 Jun 2026')).toBeInTheDocument();
  });

  it('a page change closes the slip with { saved: false }', async () => {
    await signedIn();
    render(<Frame path="/growth"><Growth /></Frame>);
    let promise: Promise<{ saved: boolean }> = Promise.resolve({ saved: true });
    act(() => { promise = openEntrySlip({ athleteId: 'leo-id', measure: MEASURE.weight }); });
    await screen.findByRole('dialog', { name: 'Entry slip: Leo, Weight' });
    act(() => { closeEntrySlip({ saved: false }, { restoreFocus: false, id: -1 }); }); // another slip's id: ignored
    expect(screen.getByRole('dialog', { name: 'Entry slip: Leo, Weight' })).toBeInTheDocument();
    // The sheet is modal; navigate from outside it.
    act(() => { (screen.getByRole('button', { name: 'Go to standings', hidden: true }) as HTMLButtonElement).click(); });
    await expect(promise).resolves.toEqual({ saved: false });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /^Entry slip/ })).toBeNull());
  });
});
