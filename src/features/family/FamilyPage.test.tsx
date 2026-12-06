import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AthleteLatestSummary, AthleteResults, AthleteView, SourceStatus } from '../../domain/athlete';
import { resetClock, setClock } from '../../domain/clock';
import { useAccountStore } from '../../stores/AccountStore';
import type { FamilyResults } from '../../stores/athleteSource';
import { useAthleteStore } from '../../stores/AthleteStore';
import { useMeasuresStore } from '../../stores/MeasuresStore';
import { mockCommands } from '../../test/apiMock';
import { athletesResponse, ava, evaluationResponse, leo, mia, valuesResponse } from '../../test/athleteFixtures';
import { rankedFor } from '../../test/catalogueFixture';
import i18nForTests from '../../test/i18nForTests';
import { setAccount, startParentSession } from '../../test/sessions';
import { NO_COMBINE_DAY, type CombineDayStatus } from '../combine-day/combineDayStatus';
import { useNotificationPreferencesStore } from '../notifications/notificationPreferencesStore';
import { AVA, AVA_LATEST, DESIGN_MEASURES, LEO, LEO_LATEST, MIA, MIA_LATEST, results } from '../scorecard/__fixtures__/designStates';
import { AppShell } from '../shell/AppShell';

import { FamilyPage } from './FamilyPage';

// G4-C5: the Family page. Athletes and results come ONLY from useFamilyResults() (mocked here with the design's
// Parker fixtures); AthleteStore is left empty (or holds other data) to prove the page never reads it. Fixed clock:
// 5 Dec 2026.

vi.mock('../../i18', () => import('../../test/i18nForTests'));
vi.mock('../../pages/EvaluationDashboard', () => ({ default: () => <div data-testid="old-dashboard" /> }));

const fam = vi.hoisted(() => ({ value: null as FamilyResults | null }));
vi.mock('../../stores/athleteSource', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../stores/athleteSource')>()),
  useFamilyResults: () => fam.value,
}));

const combineDay = vi.hoisted(() => ({ byId: {} as Record<string, CombineDayStatus> }));
vi.mock('../combine-day/combineDayStatus', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../combine-day/combineDayStatus')>();
  return { ...actual, useCombineDayStatus: (id: string | null) => (id && combineDay.byId[id]) || actual.NO_COMBINE_DAY };
});

const editor = vi.hoisted(() => ({ add: vi.fn(() => Promise.resolve(null)), edit: vi.fn(() => Promise.resolve(null)) }));
vi.mock('./athletes/athleteEditorStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./athletes/athleteEditorStore')>()),
  openAdd: editor.add,
  openEdit: editor.edit,
}));

// Top fives from the design (dk.py LEO, MIA; d_g2.py TOP5 for Ava).
const LEO_SCORES = { basketball: 1.52, volleyball: 1.9, rowing: 2.3, swimming: 2.7, team_handball: 3.1, golf: 5.2 };
const MIA_SCORES = { volleyball: 1.71, rowing: 2.48, tennis: 2.83, basketball: 3.9, swimming: 4.35 };
const AVA_SCORES = { gymnastics: 1.4, diving: 1.9, stunt_cheer_flyer: 2.2, synchronized_swimming: 2.6, swimming: 4.8 };

const summary = (sharpness: number, lastHeightOn = '2026-09-12'): AthleteLatestSummary =>
  ({ valuesCount: 10, notationsCount: 2, sharpness, lastHeightOn, openCombineDayRequestOn: null });

function familyOf(athletes: AthleteView[], over: Partial<FamilyResults> = {}, resultsOver: Record<string, Partial<AthleteResults>> = {}): FamilyResults {
  const base: Record<string, { latest: typeof MIA_LATEST; res: AthleteResults; sum: AthleteLatestSummary }> = {
    'leo-id': { latest: LEO_LATEST, res: results({ ...rankedFor(LEO_SCORES, LEO.plays), sharpness: 58 }), sum: summary(58) },
    'mia-id': { latest: MIA_LATEST, res: results({ ...rankedFor(MIA_SCORES, MIA.plays), sharpness: 61 }), sum: summary(61) },
    'ava-id': { latest: AVA_LATEST, res: results({ ...rankedFor(AVA_SCORES, AVA.plays), sharpness: 32 }), sum: summary(32, '2026-08-20') },
  };
  const pick = (a: AthleteView) => base[a.id] ?? base['mia-id'];
  return {
    athletes,
    resultsById: Object.fromEntries(athletes.map((a) => [a.id, { ...pick(a).res, ...resultsOver[a.id] }])),
    latestById: Object.fromEntries(athletes.map((a) => [a.id, pick(a).latest])),
    summaryById: Object.fromEntries(athletes.map((a) => [a.id, pick(a).sum])),
    statusById: Object.fromEntries(athletes.map((a) => [a.id, 'ready' as SourceStatus])),
    listStatus: 'ready',
    remeasureAfterDays: 90,
    status: 'ready',
    ...over,
  };
}

const PARKERS = [LEO, MIA, AVA];

function setPhone(phone: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: phone, media: query, onchange: null,
    addListener: () => undefined, removeListener: () => undefined,
    addEventListener: () => undefined, removeEventListener: () => undefined, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

function Probe() {
  const location = useLocation();
  return <output data-testid="location" data-path={location.pathname} data-search={location.search} />;
}

function renderFamily(family: FamilyResults = familyOf(PARKERS), { shell = false } = {}) {
  fam.value = family;
  const page = (
    <Routes>
      <Route path="/family" element={<FamilyPage />} />
      <Route path="*" element={<div data-testid="elsewhere" />} />
    </Routes>
  );
  return render(
    <I18nextProvider i18n={i18nForTests}>
      <MemoryRouter initialEntries={['/family']}>
        {shell ? <AppShell>{page}</AppShell> : page}
        <Probe />
      </MemoryRouter>
    </I18nextProvider>,
  );
}

const card = (name: string) => screen.getByRole('article', { name });
const location = () => screen.getByTestId('location');

beforeEach(() => {
  localStorage.clear();
  setClock(() => new Date(2026, 11, 5, 12));
  setPhone(false);
  combineDay.byId = {};
  editor.add.mockClear();
  editor.edit.mockClear();
  useAthleteStore.getState().reset();
  useMeasuresStore.setState({ status: 'ready', measures: DESIGN_MEASURES, error: null });
});
afterEach(() => {
  cleanup();
  resetClock();
  useMeasuresStore.getState().reset();
});

describe('Family layout (three athletes)', () => {
  it('three cards in family order with the line, sharpness, No. 1 and the played sport’s rank; AthleteStore untouched', () => {
    renderFamily();
    expect(useAthleteStore.getState().athletes).toEqual([]); // the page read nothing from the store
    expect(screen.getByRole('heading', { level: 1, name: 'My athletes' })).toBeInTheDocument();
    expect(screen.getByText('Leo, Mia and Ava. Each has their own card, colour and standings.')).toBeInTheDocument();
    const list = screen.getByRole('list', { name: 'Athlete cards' });
    expect(within(list).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Leo', 'Mia', 'Ava']);

    const leoCard = card('Leo');
    expect(within(leoCard).getByText('14 · Boy · born March 2012')).toBeInTheDocument();
    expect(within(leoCard).getByRole('img', { name: /^Sharpness 58 out of 100/ })).toBeInTheDocument();
    expect(within(leoCard).getByText('No. 1 so far')).toBeInTheDocument();
    expect(within(leoCard).getByText('Basketball')).toBeInTheDocument();
    expect(within(leoCard).getByText('Plays volleyball')).toBeInTheDocument();
    expect(within(leoCard).getByText('No. 2 of 33')).toBeInTheDocument();
    expect(within(leoCard).getAllByRole('img', { name: /^Letter patch/ }).map((p) => p.getAttribute('aria-label'))).toEqual([
      'Letter patch S, earned', 'Letter patch M, earned', 'Letter patch A, earned', 'Letter patch R, earned', 'Letter patch T, not earned yet',
    ]);

    expect(within(card('Mia')).getByText('11 · Girl · born August 2015')).toBeInTheDocument();
    expect(within(card('Mia')).getByText('No. 1 of 33')).toBeInTheDocument();
    expect(within(card('Ava')).getByText('Plays swimming')).toBeInTheDocument();
    expect(within(card('Ava')).getAllByRole('img', { name: /^Letter patch/ }).map((p) => (p.getAttribute('aria-label') ?? '').replace('Letter patch ', ''))).toEqual([
      'S, earned', 'M, earned', 'A, not earned yet', 'R, not earned yet', 'T, not earned yet',
    ]);
  });

  it('the total comes from the catalogue: “of 34” with 34 rows', () => {
    renderFamily(familyOf(PARKERS, {}, { 'leo-id': { total: 34 } }));
    expect(within(card('Leo')).getByText('No. 2 of 34')).toBeInTheDocument();
  });

  it('no plays → no plays line; not ranked yet (all results equal) → “—” and no rank', () => {
    const noPlays = { ...LEO, plays: [] };
    renderFamily(familyOf([noPlays, MIA], {}, { 'mia-id': { ...rankedFor({ volleyball: 3, rowing: 3 }, MIA.plays) } }));
    expect(within(card('Leo')).queryByText(/^Plays /)).toBeNull();
    expect(within(card('Mia')).getByText('No ranking yet')).toBeInTheDocument();
    expect(within(card('Mia')).getByText('Plays volleyball')).toBeInTheDocument();
    expect(within(card('Mia')).queryByText(/^No\. \d+ of/)).toBeNull();
  });

  it('next steps: Ava fills the home boxes, Leo requests Combine Day (link with ?a=, no toast), Mia “Requested”', async () => {
    combineDay.byId = { 'mia-id': { ...NO_COMBINE_DAY, state: 'requested', requestedOn: '2026-12-05' } };
    renderFamily(familyOf(PARKERS), { shell: false });
    const avaNext = within(card('Ava'));
    expect(avaNext.getByText('Fill the home boxes.')).toBeInTheDocument();
    expect(avaNext.getByText(/5 home boxes left, 1 “not sure”\. About ten minutes with a tape measure\./)).toBeInTheDocument();
    expect(avaNext.getByRole('button', { name: 'Open Ava’s scorecard' })).toBeInTheDocument();

    const leoNext = within(card('Leo'));
    expect(leoNext.getByText('Next')).toBeInTheDocument();
    expect(leoNext.getByText(/two say “not sure”\. The three timed events add the last 35 points\./)).toBeInTheDocument();
    expect(leoNext.getByRole('link', { name: 'Request Combine Day' })).toHaveAttribute('href', '/combine-day?a=leo-id');

    const miaNext = within(card('Mia'));
    expect(miaNext.getByText('Requested')).toBeInTheDocument();
    expect(miaNext.getByText('Combine Day requested on 5 Dec. We’ll contact you within 2 days.')).toBeInTheDocument();
    expect(miaNext.getByRole('link', { name: 'View request' })).toHaveAttribute('href', '/combine-day');
    expect(miaNext.queryByRole('link', { name: 'Request Combine Day' })).toBeNull();

    await userEvent.setup().click(leoNext.getByRole('link', { name: 'Request Combine Day' }));
    expect(location()).toHaveAttribute('data-path', '/combine-day');
    expect(location()).toHaveAttribute('data-search', '?a=leo-id');
    expect(useAthleteStore.getState().lastSwitch).toBeNull(); // no switch, so no toast
  });

  it.each([
    [{ ...NO_COMBINE_DAY, state: 'confirmed', scheduledOn: '2027-03-13' } as CombineDayStatus, 'Booked', 'Booked for Sat 13 Mar.'],
    [{ ...NO_COMBINE_DAY, state: 'confirmed', scheduledOn: '2027-03-13', resultsPending: true } as CombineDayStatus, 'Results soon', 'Measured 13 Mar. Results are on their way.'],
  ])('Mia’s Combine Day phase: %#', (status, badge, text) => {
    combineDay.byId = { 'mia-id': status };
    renderFamily();
    expect(within(card('Mia')).getByText(badge)).toBeInTheDocument();
    expect(within(card('Mia')).getByText(text)).toBeInTheDocument();
  });

  it('Mia without a request: row 4, Request Combine Day', () => {
    renderFamily();
    expect(within(card('Mia')).getByRole('link', { name: 'Request Combine Day' })).toHaveAttribute('href', '/combine-day?a=mia-id');
  });

  it('“Scorecard” selects the athlete (source link) and opens /scorecard', async () => {
    renderFamily();
    const select = vi.spyOn(useAthleteStore.getState(), 'selectAthlete');
    await userEvent.setup().click(within(card('Mia')).getByRole('button', { name: 'Mia’s scorecard' }));
    expect(select).toHaveBeenCalledWith('mia-id', 'link');
    expect(location()).toHaveAttribute('data-path', '/scorecard');
    select.mockRestore();
  });

  it('Edit {Name} opens the editor for that athlete; Add athlete opens Add', async () => {
    renderFamily();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Edit Ava' }));
    expect(editor.edit).toHaveBeenCalledWith('ava-id');
    await user.click(screen.getByRole('button', { name: 'Add athlete' }));
    expect(editor.add).toHaveBeenCalledTimes(1);
  });

  it('cards fill in as results arrive (skeleton while loading); a failed evaluation shows only on that card', () => {
    const f = familyOf(PARKERS);
    delete f.resultsById['ava-id'];
    delete f.latestById['ava-id'];
    f.statusById['ava-id'] = 'loading';
    delete f.resultsById['leo-id'];
    f.statusById['leo-id'] = 'error';
    renderFamily(f);
    expect(card('Ava')).toHaveAttribute('aria-busy', 'true');
    expect(within(card('Ava')).queryByRole('img', { name: /^Letter patch/ })).toBeNull();
    expect(within(card('Ava')).getByRole('img', { name: /^Sharpness 32/ })).toBeInTheDocument(); // from GetAthletes, before the evaluation
    expect(within(card('Leo')).getByText('Couldn’t load the standings.')).toBeInTheDocument();
    expect(within(card('Leo')).queryByText('No. 1 so far')).toBeNull();
    expect(within(card('Leo')).queryByText(/^No\. \d+ of/)).toBeNull();
    // Leo's values are in: his patches and next step still show.
    expect(within(card('Leo')).getByRole('link', { name: 'Request Combine Day' })).toBeInTheDocument();
    expect(within(card('Mia')).getByText('No. 1 of 33')).toBeInTheDocument();
  });

  it('no add tile with three athletes; a tile with two; Add disabled at ten with the reason', () => {
    renderFamily();
    expect(screen.queryByRole('button', { name: /Add another athlete/ })).toBeNull();
    cleanup();

    renderFamily(familyOf([MIA, AVA]));
    expect(screen.getByText('Mia and Ava. Each has her own card, colour and standings.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Add another athlete/ })).toBeInTheDocument();
    cleanup();

    const ten = Array.from({ length: 10 }, (_, i) => ({ ...AVA, id: `kid-${i}`, name: `Kid${i}` }));
    renderFamily(familyOf(ten));
    const add = screen.getByRole('button', { name: 'Add athlete' });
    expect(add).toBeDisabled();
    expect(add).toHaveAccessibleDescription('Ten athletes is the most one account holds.');
    expect(screen.getByText('10 athletes. Each has her own card, colour and standings.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add another athlete/ })).toBeNull();
  });

  it('never compares siblings: no “ahead”, “better” or ranks between athletes', () => {
    renderFamily();
    const text = document.body.textContent ?? '';
    expect(text).not.toMatch(/ahead|better than|behind|best in the family|vs\.?/i);
  });
});

// G4-C6: the shared-sport hints sit under the cards. Ava gets the design's top 5 (_src/d_g2.py TOP5: acrobatics in,
// swimming out), which shares nothing with Leo's or Mia's.
describe('shared-sport hints', () => {
  const avaDesign = rankedFor({ ...AVA_SCORES, swimming: 6, acrobatics_and_tumbling: 3 }, AVA.plays);
  const designFamily = (athletes = PARKERS) => familyOf(athletes, {}, { 'ava-id': avaDesign });
  const hintsOnPage = () => screen.queryAllByRole('complementary', { name: 'A sport they share' });

  it('Family: one hint for Leo and Mia under the cards, with the links; none for Ava', () => {
    renderFamily(designFamily());
    const [hint] = hintsOnPage();
    expect(hintsOnPage()).toHaveLength(1);
    expect(hint).toHaveTextContent('Leo and Mia both have volleyball and rowing in their top 3.');
    expect(within(hint).getByText('Train together?')).toBeInTheDocument();
    expect(within(hint).getAllByRole('link').map((l) => l.textContent)).toEqual(['Leo’s volleyball', 'Mia’s volleyball']);
    const list = screen.getByRole('list', { name: 'Athlete cards' });
    expect(list.compareDocumentPosition(hint) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(list.contains(hint)).toBe(false);
    expect(hint).not.toHaveTextContent(/Ava/);
  });

  it('Mia and Ava (nothing shared): no hint and nothing said', () => {
    renderFamily(designFamily([MIA, AVA]));
    expect(hintsOnPage()).toHaveLength(0);
    expect(document.body.textContent).not.toMatch(/both have|top 3|top 5|Train/);
  });

  it('one athlete: no hint', () => {
    renderFamily(designFamily([MIA]));
    expect(hintsOnPage()).toHaveLength(0);
  });

  it('phone: the hint under the compact cards, without links', () => {
    setPhone(true);
    renderFamily(designFamily());
    const [hint] = hintsOnPage();
    expect(hint).toHaveTextContent('Leo and Mia both have volleyball and rowing in their top 3.');
    expect(within(hint).queryAllByRole('link')).toHaveLength(0);
    const list = screen.getByRole('list', { name: 'Athlete cards' });
    expect(list.compareDocumentPosition(hint) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('states', () => {
  it('GetAthletes failed → the Retry state, never the no-athlete page', () => {
    renderFamily(familyOf([], { listStatus: 'error', status: 'error' }));
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Name your first athlete' })).toBeNull();
  });

  it('no athlete → G4-C4’s first-athlete page: the form inline with the empty preview, no dialog', () => {
    mockCommands({}); // the form loads the sport catalogue (the default handler answers it)
    renderFamily(familyOf([]));
    expect(screen.getByRole('heading', { level: 1, name: 'Name your first athlete' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'My athletes' })).toBeNull();
    const form = screen.getByRole('form', { name: 'Your first athlete' });
    expect(within(form).getByRole('textbox', { name: 'Name' })).toBeInTheDocument();
    expect(within(form).getByRole('button', { name: 'Save athlete' })).toBeDisabled();
    expect(within(form).getByTestId('athlete-card-preview')).toHaveTextContent('Your athlete');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(editor.add).not.toHaveBeenCalled();
  });
});

describe('one athlete: Profile', () => {
  it('“Mia’s profile”, her card, the quiet add line, no “My athletes”', async () => {
    renderFamily(familyOf([MIA]));
    expect(screen.getByRole('heading', { level: 1, name: 'Mia’s profile' })).toBeInTheDocument();
    expect(screen.getByText('Her card, and the account that looks after it.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'My athletes' })).toBeNull();
    expect(card('Mia')).toBeInTheDocument();
    expect(screen.getByText('Another athlete in the family?')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add another athlete/ })).toBeNull();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Add athlete' }));
    expect(editor.add).toHaveBeenCalledTimes(1);
  });

  it('“His card” for a boy', () => {
    renderFamily(familyOf([LEO]));
    expect(screen.getByText('His card, and the account that looks after it.')).toBeInTheDocument();
  });
});

describe('phone', () => {
  beforeEach(() => setPhone(true));

  it('compact cards: “14 · plays volleyball”, n/100, patches, “No. 1: Basketball”, the next step as a line', () => {
    combineDay.byId = { 'mia-id': { ...NO_COMBINE_DAY, state: 'requested', requestedOn: '2026-12-05' } };
    renderFamily();
    expect(screen.getByRole('heading', { level: 1, name: 'My athletes' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument();
    const leoCard = card('Leo');
    expect(within(leoCard).getByText('14 · plays volleyball')).toBeInTheDocument();
    expect(within(leoCard).getByRole('img', { name: 'Sharpness 58 out of 100' })).toHaveTextContent('58/100');
    expect(within(leoCard).getByText('Basketball')).toBeInTheDocument();
    expect(within(leoCard).getByText('No. 1:')).toBeInTheDocument();
    expect(within(leoCard).getByText('Request Combine Day')).toBeInTheDocument();
    expect(within(card('Mia')).getByText('Requested')).toBeInTheDocument();
    expect(within(card('Mia')).getByText('We’ll contact you.')).toBeInTheDocument();
    expect(within(card('Ava')).getByText('Fill the home boxes')).toBeInTheDocument();
    // One link per card (the whole card), plus its pencil.
    expect(within(leoCard).getAllByRole('link')).toHaveLength(1);
    expect(within(leoCard).getByRole('button', { name: 'Edit Leo' })).toBeInTheDocument();
  });

  it('the compact card opens that scorecard with “Now showing Mia” (the athlete changed)', async () => {
    mockCommands({
      'athletes/getAthletes': () => athletesResponse([leo, mia, ava]),
      'athletes/getAthleteValues': (b) => valuesResponse(b.athleteId as string),
      'athletes/evaluateAthlete': (b) => evaluationResponse(b.athleteId as string),
    });
    setAccount('parent');
    await startParentSession();
    act(() => { useAthleteStore.getState().selectAthlete('leo-id', 'tab'); });
    renderFamily(familyOf(PARKERS), { shell: true });
    await userEvent.setup().click(within(card('Mia')).getByRole('link', { name: 'Open Mia’s scorecard' }));
    await waitFor(() => expect(location()).toHaveAttribute('data-path', '/scorecard'));
    expect(useAthleteStore.getState().lastSwitch).toMatchObject({ source: 'link', athleteId: 'mia-id', changed: true });
    expect(await screen.findByText('Now showing Mia')).toBeInTheDocument();
  });

  it('one athlete: “Mia’s profile” and her compact card', () => {
    renderFamily(familyOf([MIA]));
    expect(screen.getByRole('heading', { level: 1, name: 'Mia’s profile' })).toBeInTheDocument();
    expect(within(card('Mia')).getByText('11 · plays volleyball')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'My athletes' })).toBeNull();
  });
});

describe('keyboard', () => {
  it('Add athlete, then per card: Edit, the next step’s action, Scorecard, in order', async () => {
    renderFamily();
    const user = userEvent.setup();
    const names: string[] = [];
    for (let i = 0; i < 10; i++) {
      await user.tab();
      const el = document.activeElement as HTMLElement;
      names.push(el.getAttribute('aria-label') ?? el.textContent?.trim() ?? '');
    }
    expect(names).toEqual([
      'Add athlete',
      'Edit Leo', 'Request Combine Day', 'Leo’s scorecard',
      'Edit Mia', 'Request Combine Day', 'Mia’s scorecard',
      'Edit Ava', 'Open Ava’s scorecard', 'Ava’s scorecard',
    ]);
    await user.keyboard('{Enter}');
    expect(location()).toHaveAttribute('data-path', '/scorecard');
  });

  it('phone: the compact card and its pencil are both reachable', async () => {
    setPhone(true);
    renderFamily();
    const user = userEvent.setup();
    await user.tab();
    expect(document.activeElement).toHaveTextContent('Add');
    await user.tab();
    expect(document.activeElement).toHaveAccessibleName('Open Leo’s scorecard');
    await user.tab();
    expect(document.activeElement).toHaveAccessibleName('Edit Leo');
  });
});

describe('the account (G4-C7)', () => {
  const DANA = { email: 'dana@parker.test', displayName: 'Dana Parker', hasPassword: true, isAdmin: false };
  beforeEach(() => {
    useAccountStore.getState().reset();
    useNotificationPreferencesStore.getState().reset();
    setAccount('parent');
    mockCommands({
      'identity/getAccount': () => DANA,
      'notifications/getNotificationPreferences': () => ({ combineDay: { inApp: true, email: true }, measureAgain: { inApp: true, email: false } }),
    });
  });
  afterEach(() => vi.restoreAllMocks());

  const accountCards = () => screen.getAllByRole('region').filter((r) => r.classList.contains('acc-card'));

  it('Family: h2 "Account" under the cards, then Profile, Notifications, Privacy & data and Sign out in one row', async () => {
    renderFamily();
    const heading = screen.getByRole('heading', { level: 2, name: 'Account' });
    const grid = screen.getByRole('list', { name: 'Athlete cards' });
    expect(grid.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(await screen.findByText('Dana Parker')).toBeInTheDocument();
    expect(accountCards().map((c) => c.getAttribute('aria-labelledby') && within(c).getByRole('heading', { level: 3 }).textContent))
      .toEqual(['Profile', 'Notifications', 'Privacy & data', 'Sign out']);
    // G5-C4 wired the settings card (README decision 9): its four switches.
    expect(await screen.findAllByRole('switch')).toHaveLength(4);
  });

  it('Profile: the account sits in the right column, above "Another athlete in the family?"', async () => {
    renderFamily(familyOf([MIA]));
    const side = document.querySelector('.fam-pgrid__side') as HTMLElement;
    expect(await within(side).findByText('Dana Parker')).toBeInTheDocument();
    expect(within(side).getAllByRole('region').filter((r) => r.classList.contains('acc-card'))).toHaveLength(4);
    const quiet = within(side).getByText('Another athlete in the family?');
    expect(within(side).getByRole('region', { name: 'Sign out' }).compareDocumentPosition(quiet) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('no athlete: Profile, Notifications, Privacy & data and Sign out under "Name your first athlete"', async () => {
    renderFamily(familyOf([]));
    expect(screen.getByRole('heading', { level: 1, name: 'Name your first athlete' })).toBeInTheDocument();
    expect(await screen.findByText('Dana Parker')).toBeInTheDocument();
    expect(accountCards()).toHaveLength(4);
    expect(screen.getByRole('button', { name: 'Delete account and all cards' })).toBeInTheDocument();
  });

  it('phone: the account rows under the list', async () => {
    setPhone(true);
    renderFamily();
    expect(await screen.findByRole('button', { name: 'Profile Dana Parker · dana@parker.test' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Notifications In app: all · Email: Combine Day' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Privacy & data Download · delete · notices' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
  });

  it('keyboard: after the cards, every account control in order', async () => {
    renderFamily();
    await screen.findByText('Dana Parker');
    await screen.findAllByRole('switch');
    const scorecards = screen.getAllByRole('button', { name: /’s scorecard$/ });
    scorecards[scorecards.length - 1].focus();
    const user = userEvent.setup();
    const names: string[] = [];
    for (let i = 0; i < 24 && names[names.length - 1] !== 'Sign out'; i++) {
      await user.tab();
      const el = document.activeElement as HTMLElement;
      names.push(el.getAttribute('aria-label') ?? el.textContent?.trim() ?? '');
    }
    // G4-C6's shared-sport hint links sit between the cards and the account; then the account, in order (G5-C4's
    // four switches after the profile).
    const start = names.indexOf('Edit profile');
    expect(names.slice(0, start).every((name) => /’s /.test(name))).toBe(true);
    expect(names.slice(start)).toEqual(['Edit profile', 'Change password',
      'Combine Day, in the app', 'Combine Day, by email', 'Time to measure again, in the app', 'Time to measure again, by email',
      'Download my data', 'Privacy notice', 'Terms', 'Delete account and all cards', 'Sign out']);
  });
});
