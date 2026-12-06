import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AthleteDto, AthleteSummaryDto } from '../../../api/types';
import type { Athlete } from '../../../domain/athlete';
import { resetClock, setClock } from '../../../domain/clock';
import { useAthleteStore } from '../../../stores/AthleteStore';
import { useMeasuresStore } from '../../../stores/MeasuresStore';
import { useSportCatalogStore } from '../../../stores/SportCatalogStore';
import { bodiesFor, type CommandHandler, httpError, mockCommands } from '../../../test/apiMock';
import { athleteDto, athletesResponse, ava, evaluationResponse, leo, mia, valuesResponse } from '../../../test/athleteFixtures';
import i18nForTests from '../../../test/i18nForTests';
import { setAccount, startParentSession } from '../../../test/sessions';
import { DESIGN_MEASURES } from '../../scorecard/__fixtures__/designStates';
import { AppShell } from '../../shell/AppShell';

import { AthleteEditorHost } from './AthleteEditorHost';
import { openAdd, openEdit, registerInlineAdd, resetAthleteEditor, useAthleteEditorStore } from './athleteEditorStore';

// G4-C3: the athlete form, its dialog and sheet, openAdd / openEdit and delete, against a mocked API (the real
// adapters, store and SaveError mapping run). Made-up Parker fixtures; a fixed clock (5 Dec 2026).

vi.mock('../../../i18', () => import('../../../test/i18nForTests'));

function setPhone(phone: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: phone, media: query, onchange: null,
    addListener: () => undefined, removeListener: () => undefined,
    addEventListener: () => undefined, removeEventListener: () => undefined, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

function Probe() {
  const location = useLocation();
  return <output data-testid="location" data-path={location.pathname} />;
}

const noah = (over: Partial<AthleteDto> = {}): AthleteDto => ({
  id: 'noah-id', name: 'Noah', birthYear: 2020, birthMonth: 3, gender: 'Male', colour: 'purple', plays: [{ sport: 'soccer', position: null }],
  consentGivenAt: '2026-12-05T10:00:00Z', consentVersion: 'placeholder', createdAt: '2026-12-05T10:00:00Z', updatedAt: '2026-12-05T10:00:00Z', ...over,
});

let list: AthleteSummaryDto[];

function api(overrides: Record<string, CommandHandler> = {}) {
  return mockCommands({
    'athletes/getAthletes': () => athletesResponse(list),
    'athletes/getAthleteValues': (b) => valuesResponse(b.athleteId as string),
    'athletes/evaluateAthlete': (b) => evaluationResponse(b.athleteId as string),
    // A small stateful server: GetAthletes answers what create, update and delete left behind.
    'athletes/createAthlete': (b) => {
      const created = noah({ ...(b as Partial<AthleteDto>), id: 'noah-id' });
      list = [...list, { athlete: created, latest: { valuesCount: 0, notationsCount: 0, sharpness: 16, lastHeightOn: null, openCombineDayRequestOn: null } }];
      return created;
    },
    'athletes/updateAthlete': (b) => {
      const current = list.find((s) => s.athlete?.id === b.athleteId) as AthleteSummaryDto;
      const updated = athleteDto(current, { ...(b as Partial<AthleteDto>), id: b.athleteId as string });
      list = list.map((s) => (s === current ? { ...s, athlete: updated } : s));
      return updated;
    },
    'athletes/deleteAthlete': (b) => {
      list = list.filter((s) => s.athlete?.id !== b.athleteId);
      return '';
    },
    ...overrides,
  });
}

/** The host on a page with the probe; `shell` renders AppShell around it (the "Now showing" toast lives there). */
function renderHost(path = '/standings', { shell = false } = {}) {
  const page = <Routes><Route path="*" element={<Probe />} /></Routes>;
  return render(
    <I18nextProvider i18n={i18nForTests}>
      <MemoryRouter initialEntries={[path]}>
        {shell ? <AppShell>{page}</AppShell> : <>{page}<AthleteEditorHost /></>}
      </MemoryRouter>
    </I18nextProvider>,
  );
}

const pathIs = (path: string) => waitFor(() => expect(screen.getByTestId('location')).toHaveAttribute('data-path', path));
const dialog = () => screen.getByRole('dialog');
const save = (name: RegExp | string = /^Save athlete$|^Save changes$/) => screen.getByRole('button', { name });
const store = () => useAthleteStore.getState();

async function startWith(athletes: AthleteSummaryDto[]) {
  list = athletes;
  setAccount('parent');
  await startParentSession();
}

async function openAddDialog(options?: Parameters<typeof openAdd>[1], initial?: Parameters<typeof openAdd>[0]) {
  let promise!: Promise<Athlete | null>;
  act(() => { promise = openAdd(initial, options); });
  await screen.findByRole('dialog', { name: 'Add athlete' });
  return promise;
}

async function openEditDialog(id: string, name: string) {
  let promise!: Promise<Athlete | null>;
  act(() => { promise = openEdit(id); });
  await screen.findByRole('dialog', { name: `Edit ${name}` });
  return promise;
}

type User = ReturnType<typeof userEvent.setup>;

async function addSport(user: User, name: string) {
  await user.click(await screen.findByRole('button', { name: 'Add a sport' }));
  await user.click(within(screen.getByRole('list', { name: 'Sports to add' })).getByRole('button', { name: new RegExp(`^${name}`) }));
}

async function fillNoah(user: User, { consent = true } = {}) {
  await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Noah');
  await user.selectOptions(screen.getByRole('combobox', { name: 'Birth month' }), '3');
  await user.selectOptions(screen.getByRole('combobox', { name: 'Birth year' }), '2020');
  await user.click(screen.getByRole('button', { name: 'Boy' }));
  if (consent) await user.click(screen.getByRole('checkbox', { name: /parent or guardian/ }));
}

beforeEach(() => {
  localStorage.clear();
  useMeasuresStore.setState({ status: 'ready', measures: DESIGN_MEASURES, error: null });
  setClock(() => new Date(2026, 11, 5, 12));
  setPhone(false);
  resetAthleteEditor();
  useSportCatalogStore.getState().reset();
});

afterEach(() => {
  cleanup();
  resetAthleteEditor();
  resetClock();
  vi.restoreAllMocks();
});

describe('the add form', () => {
  it('Save stays off until name, birth, gender and consent; then the age hint and form note follow the fields', async () => {
    api();
    await startWith([leo, mia, ava]);
    renderHost();
    const user = userEvent.setup();
    void openAddDialog();
    await screen.findByRole('dialog', { name: 'Add athlete' });

    expect(save('Save athlete')).toBeDisabled();
    expect(screen.getByText('Month and year are enough; no day needed.')).toBeInTheDocument();
    // C4: the preview note replaces C3's form note (points from the mocked measure list: age 10 + gender 6).
    expect(dialog()).toHaveTextContent('Saving fills Event S. Age and gender are worth 16 of the 100 sharpness points, and the S patch is earned.');
    expect(dialog()).not.toHaveTextContent('(age and gender)');

    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Noah');
    expect(save('Save athlete')).toBeDisabled();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Birth month' }), '3');
    expect(screen.getByText('Month and year are enough; no day needed.')).toBeInTheDocument();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Birth year' }), '2020');
    expect(screen.getByText('Age 6 today. Fills the Age box in Event S.')).toBeInTheDocument();
    expect(save('Save athlete')).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Boy' }));
    expect(screen.getByRole('button', { name: 'Boy' })).toHaveAttribute('aria-pressed', 'true');
    expect(save('Save athlete')).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: /parent or guardian/ }));
    await waitFor(() => expect(save('Save athlete')).toBeEnabled());

    // Design B's desktop dialog drops the name hint (C4); the phone keeps it.
    expect(screen.queryByText('A first name or a nickname. It shows on the cards and never in a web address.')).toBeNull();
    // Consent links open in a new tab, so the form is kept.
    expect(screen.getByRole('link', { name: 'Terms' })).toHaveAttribute('target', '_blank');
    expect(screen.getByRole('link', { name: 'Terms' })).toHaveAttribute('href', '/terms');
    expect(screen.getByRole('link', { name: 'Privacy notice' })).toHaveAttribute('href', '/privacy');
    expect(screen.getByText('placeholder text')).toBeInTheDocument();
  });

  it('a birth month after this month in this year is refused in the form', async () => {
    setClock(() => new Date(2026, 5, 15, 12)); // 15 Jun 2026
    api();
    await startWith([leo]);
    renderHost();
    const user = userEvent.setup();
    void openAddDialog();
    await fillNoah(user);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Birth year' }), '2026');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Birth month' }), '7');
    expect(await screen.findByText('That month hasn’t come yet. Pick the month the athlete was born.')).toBeInTheDocument();
    expect(save('Save athlete')).toBeDisabled();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Birth month' }), '6');
    await waitFor(() => expect(save('Save athlete')).toBeEnabled());
  });

  it('a name only of spaces is not a name', async () => {
    api();
    await startWith([leo]);
    renderHost();
    const user = userEvent.setup();
    void openAddDialog();
    await fillNoah(user);
    await waitFor(() => expect(save('Save athlete')).toBeEnabled());
    await user.clear(screen.getByRole('textbox', { name: 'Name' }));
    await user.type(screen.getByRole('textbox', { name: 'Name' }), '   ');
    await user.tab();
    await waitFor(() => expect(save('Save athlete')).toBeDisabled());
    expect(screen.getByText('Add a first name or a nickname.')).toBeInTheDocument();
  });
});

describe('colours', () => {
  it('colours of the others show their initial, read "taken by" and cannot be picked; the first free is preselected', async () => {
    api();
    await startWith([leo, mia, ava]);
    renderHost();
    const user = userEvent.setup();
    void openAddDialog();
    const group = await screen.findByRole('group', { name: 'Colour' });
    expect(within(group).getByRole('img', { name: 'Blue, taken by Leo' })).toHaveTextContent('L');
    expect(within(group).getByRole('img', { name: 'Red, taken by Mia' })).toHaveTextContent('M');
    expect(within(group).getByRole('img', { name: 'Green, taken by Ava' })).toHaveTextContent('A');
    expect(within(group).getAllByRole('button').map((b) => [b.getAttribute('aria-label'), b.getAttribute('aria-pressed')])).toEqual([
      ['Purple', 'true'], ['Orange', 'false'], ['Teal', 'false'],
    ]);
    await user.click(within(group).getByRole('img', { name: 'Blue, taken by Leo' }));
    expect(within(group).getByRole('button', { name: 'Purple' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(within(group).getByRole('button', { name: 'Teal' }));
    expect(within(group).getByRole('button', { name: 'Teal' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(group).getByRole('button', { name: 'Purple' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('with all six colours used, every colour can be picked', async () => {
    const six = ['blue', 'red', 'green', 'purple', 'orange', 'teal'].map((colour, i) => ({
      ...leo, athlete: { ...(leo.athlete as AthleteDto), id: `k${i}`, name: ['Leo', 'Mia', 'Ava', 'Noah', 'Zoe', 'Sam'][i], colour, createdAt: `2026-01-0${i + 1}T09:00:00Z` },
    }));
    api();
    await startWith(six);
    renderHost();
    void openAddDialog();
    const group = await screen.findByRole('group', { name: 'Colour' });
    expect(within(group).queryAllByRole('img')).toHaveLength(0);
    expect(within(group).getAllByRole('button')).toHaveLength(6);
    expect(within(group).getByRole('button', { name: 'Blue' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(group).getByRole('button', { name: 'Red, also used by Mia' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('edit: the athlete’s own colour is picked; the others’ are taken', async () => {
    api();
    await startWith([leo, mia, ava]);
    renderHost();
    void openEditDialog('mia-id', 'Mia');
    const group = await screen.findByRole('group', { name: 'Colour' });
    expect(within(group).getByRole('button', { name: 'Red' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(group).getByRole('img', { name: 'Blue, taken by Leo' })).toBeInTheDocument();
    expect(within(group).getByRole('img', { name: 'Green, taken by Ava' })).toBeInTheDocument();
  });
});

describe('plays', () => {
  it('adds a sport from the searchable list; a position select only where positions exist; remove; no duplicates', async () => {
    const spy = api();
    await startWith([leo]);
    renderHost();
    const user = userEvent.setup();
    void openAddDialog();
    await fillNoah(user);

    await user.click(await screen.findByRole('button', { name: 'Add a sport' }));
    const picker = screen.getByRole('list', { name: 'Sports to add' });
    expect(within(picker).getAllByRole('button')).toHaveLength(33); // the catalogue's total, nothing added yet
    // Football, Softball and Stunt Cheer list their positions.
    expect(within(picker).getByRole('button', { name: /^Football/ })).toHaveTextContent('Positions: Quarterback, Running Back, Wide Receiver, Tight End, Offensive Lineman');
    await user.type(screen.getByRole('searchbox', { name: 'Find a sport' }), 'socc');
    expect(within(picker).getAllByRole('button').map((b) => b.textContent)).toEqual(['Soccer']);
    await user.keyboard('{Enter}');
    expect(screen.getByText('no positions in this sport')).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Soccer position' })).toBeNull();

    await addSport(user, 'Volleyball');
    const position = screen.getByRole('combobox', { name: 'Volleyball position' });
    expect(position).toHaveFocus();
    expect(within(position).getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Position (optional)', 'Outside Hitter', 'Setter', 'Right Side Hitter', 'Middle Blocker', 'Libero', 'Defensive Specialist',
    ]);
    await user.selectOptions(position, 'Setter');

    // Added sports are not offered again.
    await user.click(screen.getByRole('button', { name: 'Add a sport' }));
    const names = within(screen.getByRole('list', { name: 'Sports to add' })).getAllByRole('button').map((b) => b.textContent ?? '');
    expect(names).toHaveLength(31);
    expect(names.some((n) => n.startsWith('Soccer') || n.startsWith('Volleyball'))).toBe(false);
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog', { name: 'Add athlete' })).toBeInTheDocument(); // Escape closed the list only
    expect(screen.getByRole('button', { name: 'Add a sport' })).toHaveFocus();

    await addSport(user, 'Swimming');
    await user.click(screen.getByRole('button', { name: 'Remove Swimming' }));
    expect(screen.queryByText('Swimming')).toBeNull();

    await user.click(save('Save athlete'));
    await waitFor(() => expect(bodiesFor(spy, 'athletes/createAthlete')).toHaveLength(1));
    // The position is stored as the computation name, never "setter".
    expect(bodiesFor(spy, 'athletes/createAthlete')[0].plays).toEqual([
      { sport: 'soccer', position: null }, { sport: 'volleyball', position: 'volleyball_setter' },
    ]);
  });

  it('a search finds positions too: "quarter" offers Quarterback (Football) and adds it with the position', async () => {
    const spy = api();
    await startWith([leo]);
    renderHost();
    const user = userEvent.setup();
    void openAddDialog();
    await fillNoah(user);
    await user.click(await screen.findByRole('button', { name: 'Add a sport' }));
    await user.type(screen.getByRole('searchbox', { name: 'Find a sport' }), 'quarter');
    await user.click(screen.getByRole('button', { name: 'Quarterback (Football)' }));
    expect(screen.getByRole('combobox', { name: 'Football position' })).toHaveValue('football_quarterback');
    await user.click(save('Save athlete'));
    await waitFor(() => expect(bodiesFor(spy, 'athletes/createAthlete')[0]?.plays).toEqual([{ sport: 'football', position: 'football_quarterback' }]));
  });

  it('at five sports, Add a sport is off with "Five sports at most."', async () => {
    api();
    await startWith([leo]);
    renderHost();
    const user = userEvent.setup();
    void openAddDialog();
    for (const sport of ['Soccer', 'Swimming', 'Tennis', 'Rowing', 'Golf']) await addSport(user, sport);
    expect(screen.getByRole('button', { name: 'Add a sport' })).toBeDisabled();
    expect(screen.getByText('Five sports at most.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove Golf' }));
    expect(screen.getByRole('button', { name: 'Add a sport' })).toBeEnabled();
  });
});

describe('saving', () => {
  it('create sends B2’s request with consentVersion and plays as catalogue keys', async () => {
    const spy = api();
    await startWith([leo, mia, ava]);
    renderHost();
    const user = userEvent.setup();
    void openAddDialog();
    await fillNoah(user);
    await addSport(user, 'Soccer');
    await user.type(screen.getByRole('textbox', { name: 'Name' }), '  ');
    await user.click(save('Save athlete'));
    await waitFor(() => expect(bodiesFor(spy, 'athletes/createAthlete')).toHaveLength(1));
    expect(bodiesFor(spy, 'athletes/createAthlete')[0]).toEqual({
      name: 'Noah', birthYear: 2020, birthMonth: 3, gender: 'Male', colour: 'purple', plays: [{ sport: 'soccer', position: null }], consentVersion: 'placeholder',
    });
  });

  it('edit sends UpdateAthlete without consent; a changed birth date drops the cached results; name and colour change the list at once', async () => {
    const spy = api();
    await startWith([leo, mia, ava]);
    await store().ensureResults('mia-id');
    renderHost();
    const user = userEvent.setup();
    const promise = openEditDialog('mia-id', 'Mia');
    await screen.findByRole('dialog', { name: 'Edit Mia' });
    expect(screen.getByRole('combobox', { name: 'Birth month' })).toHaveValue('8');
    expect(screen.getByRole('combobox', { name: 'Birth year' })).toHaveValue('2015');
    expect(screen.getByRole('button', { name: 'Girl' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Volleyball')).toBeInTheDocument();
    // C4 moves the re-rank sentence from the birth hint into the preview note.
    expect(screen.getByText('Age 11 today. Fills the Age box in Event S.')).toBeInTheDocument();
    expect(dialog()).toHaveTextContent('Changing the birth date or gender re-ranks all 33 sports. The name and the colour change only how the card looks.');
    expect(screen.getByText('Consent given on 10 Jan 2026.')).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.queryByText(/Saving fills Event S/)).toBeNull();

    const name = screen.getByRole('textbox', { name: 'Name' });
    await user.clear(name);
    await user.type(name, 'Mimi');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Birth month' }), '9');
    await user.click(within(screen.getByRole('group', { name: 'Colour' })).getByRole('button', { name: 'Teal' }));
    await user.click(save('Save changes'));

    const saved = await promise;
    expect(saved).toMatchObject({ id: 'mia-id', name: 'Mimi', birthMonth: 9, colour: 'teal' });
    const [body] = bodiesFor(spy, 'athletes/updateAthlete');
    expect(body).toEqual({ athleteId: 'mia-id', name: 'Mimi', birthYear: 2015, birthMonth: 9, gender: 'Female', colour: 'teal', plays: [{ sport: 'volleyball', position: null }] });
    expect(body).not.toHaveProperty('consentVersion');
    expect(store().athletes.find((a) => a.id === 'mia-id')).toMatchObject({ name: 'Mimi', colour: 'teal' });
    expect(store().results['mia-id']).toBeUndefined();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it.each([
    ['AgeOutOfRange', { minAge: '5', maxAge: '18' }, 'The rankings cover ages 5 to 18. Check the birth month and year.'],
    ['BirthDateInFuture', {}, 'That birth month hasn’t come yet. Check the month and year.'],
    ['PlaysInvalid', { reason: 'UnknownSport', index: '0', sport: 'quidditch' }, 'Quidditch isn’t one of the sports we rank. Remove it and add the sport from the list.'],
    ['PlaysInvalid', { reason: 'UnknownPosition', index: '0', sport: 'volleyball', position: 'setter', positions: 'volleyball_setter' }, 'Setter isn’t a position in Volleyball. Pick one from the list.'],
    ['PlaysInvalid', { reason: 'Shape', max: '5' }, 'Plays holds up to five sports, each once. Check the list.'],
    ['ConsentRequired', {}, 'Tick the consent box to add an athlete.'],
    ['AthleteLimitReached', { limit: '10' }, 'An account holds at most 10 athletes.'],
  ])('a 400 %s shows its message at the top of the form, and nothing closes', async (code, errorData, message) => {
    api({ 'athletes/createAthlete': () => { throw httpError(400, { errorCode: code, code, errorMessage: 'refused', errorData }); } });
    await startWith([leo]);
    renderHost();
    const user = userEvent.setup();
    let settled = false;
    void openAddDialog().then(() => { settled = true; });
    await fillNoah(user);
    await user.click(save('Save athlete'));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(message);
    await waitFor(() => expect(alert).toHaveFocus());
    expect(screen.getByRole('dialog', { name: 'Add athlete' })).toBeInTheDocument();
    expect(save('Save athlete')).toBeEnabled();
    expect(settled).toBe(false);
  });

  it('no connection: says nothing was saved', async () => {
    api({ 'athletes/createAthlete': () => { throw Object.assign(new Error('Network Error'), { isAxiosError: true }); } });
    await startWith([leo]);
    renderHost();
    const user = userEvent.setup();
    void openAddDialog();
    await fillNoah(user);
    await user.click(save('Save athlete'));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Nothing was saved|nothing was saved/);
  });
});

describe('openAdd and openEdit', () => {
  it('openAdd resolves with the created athlete, selects it with source link and lands on its scorecard ("Now showing Noah")', async () => {
    api();
    await startWith([leo, mia, ava]);
    renderHost('/standings', { shell: true });
    const user = userEvent.setup();
    const promise = openAddDialog();
    await fillNoah(user);
    await user.click(save('Save athlete'));
    const created = await promise;
    expect(created).toMatchObject({ id: 'noah-id', name: 'Noah', birthYear: 2020, birthMonth: 3, gender: 'Male', colour: 'purple' });
    await pathIs('/scorecard');
    expect(store().selectedAthleteId).toBe('noah-id');
    expect(store().lastSwitch).toMatchObject({ source: 'link', athleteId: 'noah-id', changed: true });
    expect(await screen.findByText('Now showing Noah')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('resolves null on Cancel, on ✕ and on Escape; focus returns to what opened it', async () => {
    api();
    await startWith([leo, mia, ava]);
    renderHost();
    const user = userEvent.setup();
    const opener = document.createElement('button');
    opener.textContent = 'Open';
    document.body.appendChild(opener);
    opener.focus();

    let promise = openAddDialog();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(await promise).toBeNull();

    promise = openAddDialog();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(await promise).toBeNull();

    opener.focus();
    promise = openAddDialog();
    await user.keyboard('{Escape}');
    expect(await promise).toBeNull();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(opener).toHaveFocus());
    opener.remove();
    expect(store().athletes).toHaveLength(3);
  });

  it('with navigate: false it resolves, and neither selects, navigates nor toasts', async () => {
    api();
    await startWith([leo, mia, ava]);
    renderHost('/combine-day', { shell: true });
    const user = userEvent.setup();
    const before = store().selectedAthleteId;
    const promise = openAddDialog({ navigate: false });
    await fillNoah(user);
    await user.click(save('Save athlete'));
    expect(await promise).toMatchObject({ id: 'noah-id', name: 'Noah' });
    expect(store().selectedAthleteId).toBe(before);
    expect(store().lastSwitch).toBeNull();
    await pathIs('/combine-day');
    expect(screen.queryByText(/^Now showing/)).toBeNull();
    expect(useAthleteEditorStore.getState().toast).toBeNull();
  });

  it('with zero athletes away from /family the dialog serves it; prefilled values show', async () => {
    api();
    await startWith([]);
    renderHost('/scorecard');
    const user = userEvent.setup();
    const promise = openAddDialog({}, { name: 'Noah', birthMonth: 3, birthYear: 2020, gender: 'Male' });
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('Noah');
    expect(screen.getByText('Age 6 today. Fills the Age box in Event S.')).toBeInTheDocument();
    // No colour taken yet: the first is preselected.
    expect(within(screen.getByRole('group', { name: 'Colour' })).getByRole('button', { name: 'Blue' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('checkbox', { name: /parent or guardian/ }));
    await user.click(save('Save athlete'));
    expect(await promise).toMatchObject({ id: 'noah-id' });
    await pathIs('/scorecard');
    expect(store().selectedAthleteId).toBe('noah-id');
  });

  it('C4’s hook: with an inline add page registered and zero athletes, no dialog opens; leaving the page resolves null', async () => {
    api();
    await startWith([]);
    renderHost('/family');
    const unregister = registerInlineAdd();
    let promise!: Promise<Athlete | null>;
    act(() => { promise = openAdd({ name: 'Noah' }, { navigate: false }); });
    expect(useAthleteEditorStore.getState().request).toMatchObject({ kind: 'add', served: 'inline', navigate: false, initialValues: { name: 'Noah' } });
    expect(screen.queryByRole('dialog')).toBeNull();
    act(() => unregister());
    expect(await promise).toBeNull();
  });

  it('a newer openAdd resolves the older one with null', async () => {
    api();
    await startWith([leo]);
    renderHost();
    const first = openAddDialog();
    let second!: Promise<Athlete | null>;
    act(() => { second = openAdd(); });
    expect(await first).toBeNull();
    act(() => resetAthleteEditor());
    expect(await second).toBeNull();
  });

  it('openEdit resolves with the saved athlete; an unknown id resolves null at once', async () => {
    api();
    await startWith([leo, mia, ava]);
    renderHost();
    expect(await openEdit('nobody')).toBeNull();
    const user = userEvent.setup();
    const promise = openEditDialog('leo-id', 'Leo');
    await user.click(save('Save changes'));
    expect(await promise).toMatchObject({ id: 'leo-id', name: 'Leo' });
  });
});

describe('delete', () => {
  it('confirm in place; DeleteAthlete with cancelOpenCombineDay false; one toast; the selection moves with source tab', async () => {
    const spy = api();
    await startWith([leo, mia, ava]);
    store().selectAthlete('mia-id', 'tab');
    renderHost('/scorecard', { shell: true });
    const user = userEvent.setup();
    const promise = openEditDialog('mia-id', 'Mia');
    const section = screen.getByRole('region', { name: 'Delete Mia’s card' });
    expect(section).toHaveTextContent('Removes her scorecard, standings and growth history for good.');
    expect(within(section).queryByText(/Combine Day request/)).toBeNull();

    await user.click(within(section).getByRole('button', { name: 'Delete Mia’s card' }));
    const confirm = within(section).getByRole('group', { name: 'Delete Mia’s card for good?' });
    expect(within(confirm).getByRole('button', { name: 'Delete' })).toHaveFocus();
    // Cancel keeps the card.
    await user.click(within(confirm).getByRole('button', { name: 'Cancel' }));
    expect(bodiesFor(spy, 'athletes/deleteAthlete')).toHaveLength(0);
    await user.click(within(section).getByRole('button', { name: 'Delete Mia’s card' }));
    await user.click(within(section).getByRole('button', { name: 'Delete' }));

    expect(await promise).toBeNull();
    expect(bodiesFor(spy, 'athletes/deleteAthlete')).toEqual([{ athleteId: 'mia-id', cancelOpenCombineDay: false }]);
    expect(await screen.findByText('Mia’s card was deleted.')).toBeInTheDocument();
    expect(store().athletes.map((a) => a.name)).toEqual(['Leo', 'Ava']);
    expect(store().selectedAthleteId).toBe('leo-id');
    expect(store().lastSwitch).toMatchObject({ source: 'tab', athleteId: 'leo-id' });
    expect(screen.queryByText(/^Now showing/)).toBeNull();
    expect(screen.getAllByRole('status').filter((s) => s.classList.contains('vh-toast'))).toHaveLength(1);
    await pathIs('/scorecard');
  });

  it('the last athlete → /family', async () => {
    api();
    await startWith([ava]);
    renderHost('/scorecard');
    const user = userEvent.setup();
    void openEditDialog('ava-id', 'Ava');
    await user.click(screen.getByRole('button', { name: 'Delete Ava’s card' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await pathIs('/family');
    expect(store().athletes).toHaveLength(0);
    expect(await screen.findByText('Ava’s card was deleted.')).toBeInTheDocument();
  });

  it('with openCombineDayRequestOn: the warning shows and the call cancels the request', async () => {
    const miaWithRequest = { ...mia, latest: { ...mia.latest!, openCombineDayRequestOn: '2026-12-05' } };
    const spy = api();
    await startWith([leo, miaWithRequest, ava]);
    renderHost();
    const user = userEvent.setup();
    void openEditDialog('mia-id', 'Mia');
    const section = screen.getByRole('region', { name: 'Delete Mia’s card' });
    expect(section).toHaveTextContent('Mia has a Combine Day request (5 Dec). Deleting her card cancels the request.');
    await user.click(within(section).getByRole('button', { name: 'Delete Mia’s card' }));
    await user.click(within(section).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(bodiesFor(spy, 'athletes/deleteAthlete')).toEqual([{ athleteId: 'mia-id', cancelOpenCombineDay: true }]));
  });

  it.each([
    [{ requestedOn: '2026-12-05' }, 'Mia has a Combine Day request (5 Dec). Deleting her card cancels the request.'],
    [undefined, 'Mia has a Combine Day request. Deleting her card cancels the request.'],
  ])('a CombineDayOpen answer (%o) shows the warning and asks again; nothing is deleted until then', async (errorData, warning) => {
    let calls = 0;
    const spy = api({
      'athletes/deleteAthlete': () => {
        calls++;
        if (calls === 1) throw httpError(400, { errorCode: 'CombineDayOpen', code: 'CombineDayOpen', errorMessage: 'x', errorData });
        return '';
      },
    });
    await startWith([leo, mia, ava]);
    renderHost();
    const user = userEvent.setup();
    const promise = openEditDialog('mia-id', 'Mia');
    const section = screen.getByRole('region', { name: 'Delete Mia’s card' });
    await user.click(within(section).getByRole('button', { name: 'Delete Mia’s card' }));
    await user.click(within(section).getByRole('button', { name: 'Delete' }));

    expect(await within(section).findByRole('alert')).toHaveTextContent(warning);
    expect(store().athletes.map((a) => a.name)).toEqual(['Leo', 'Mia', 'Ava']);
    expect(screen.getByRole('dialog', { name: 'Edit Mia' })).toBeInTheDocument();
    await waitFor(() => expect(within(section).getByRole('button', { name: 'Delete' })).toHaveFocus());

    await user.click(within(section).getByRole('button', { name: 'Delete' }));
    expect(await promise).toBeNull();
    expect(bodiesFor(spy, 'athletes/deleteAthlete')).toEqual([
      { athleteId: 'mia-id', cancelOpenCombineDay: false }, { athleteId: 'mia-id', cancelOpenCombineDay: true },
    ]);
  });
});

describe('phone (375)', () => {
  it('add is a full-screen sheet with C4’s steps: Cancel at the top, step 1 “Who” with the name hint, Next pinned at the foot', async () => {
    setPhone(true);
    api();
    await startWith([leo]);
    renderHost();
    const user = userEvent.setup();
    const promise = openAddDialog();
    const sheet = dialog();
    expect(sheet.closest('.MuiDialog-paper') ?? sheet).toHaveClass('af-dlg--phone');
    const top = sheet.querySelector('.af-top') as HTMLElement;
    expect(within(top).getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
    expect(within(top).getByRole('heading', { name: 'Add athlete' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
    expect(screen.getByText('A first name or a nickname. It shows on the cards and never in a web address.')).toBeInTheDocument();
    const foot = sheet.querySelector('.af-steps__nav') as HTMLElement;
    expect(within(foot).getByRole('button', { name: 'Next: plays and colour' })).toBeDisabled();
    await user.click(within(top).getByRole('button', { name: 'Cancel' }));
    expect(await promise).toBeNull();
  });

  it('edit with delete; "Remove {Sport}" and the controls keep a 44 × 44 hit area', async () => {
    setPhone(true);
    api();
    await startWith([leo, mia, ava]);
    renderHost();
    void openEditDialog('mia-id', 'Mia');
    expect(screen.getByRole('region', { name: 'Delete Mia’s card' })).toBeInTheDocument();
    const remove = screen.getByRole('button', { name: 'Remove Volleyball' });
    // jsdom has no layout: the hit area comes from the .vh-hit class (a 44 px ::before), as on the scorecard.
    expect(remove).toHaveClass('vh-hit');
    expect(screen.getByRole('button', { name: 'Add a sport' })).toHaveClass('af-pl-add');
  });
});

it('signing out closes an open editor; its promise resolves null', async () => {
  api();
  await startWith([leo, mia, ava]);
  renderHost();
  const promise = openEditDialog('mia-id', 'Mia');
  act(() => store().startSession({ parentUserId: null, active: false }));
  expect(await promise).toBeNull();
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});
