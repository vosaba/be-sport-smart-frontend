// The guest card's import inside the app (G6-C4): the dialogs, the toast, the retry banner and the way-in hooks, with a
// mocked backend and G4's openAdd standing in for the athlete form (it creates the athlete through the real store, so
// CreateAthlete is counted). Only the made-up child "Mia" is used.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GuestCardImport } from '../../../components/guest/GuestCardImport';
import { resetClock, setClock } from '../../../domain/clock';
import { useAthleteStore } from '../../../stores/AthleteStore';
import { useGuestCardStore } from '../../../stores/GuestCardStore';
import { useMeasuresStore } from '../../../stores/MeasuresStore';
import { bodiesFor, httpError, mockCommands } from '../../../test/apiMock';
import { athleteDto, athletesResponse, ava, evaluationResponse, leo, mia, valuesResponse } from '../../../test/athleteFixtures';
import i18nForTests from '../../../test/i18nForTests';
import { setAccount, type TestAccount } from '../../../test/sessions';
import { runAfterSignIn, runAfterSignUp, useGuestCardSummary } from '../../auth/authExtensions';
import * as editor from '../../family/athletes/athleteEditorStore';
import { useAthleteEditorStore } from '../../family/athletes/athleteEditorStore';
import { DESIGN_MEASURES } from '../../scorecard/__fixtures__/designStates';
import { IMPORT_CONTEXT_KEY, IMPORT_DEFERRED_KEY, rememberImportContext } from '../importContext';
import { resetImportRun } from '../importRun';
import { resetImportUi } from '../importStore';

vi.mock('../../family/athletes/athleteEditorStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../family/athletes/athleteEditorStore')>()),
  openAdd: vi.fn(),
}));
const openAdd = vi.mocked(editor.openAdd);

function Probe() {
  const l = useLocation();
  return <output data-testid="at" data-path={l.pathname} data-search={l.search} />;
}

function Summary() {
  const summary = useGuestCardSummary();
  return <output data-testid="summary">{summary ? `${summary.name}|${summary.filledBoxes.join(',')}` : 'none'}</output>;
}

function renderAt(path: string) {
  return render(
    <I18nextProvider i18n={i18nForTests}>
      <MemoryRouter initialEntries={[path]}><GuestCardImport /><Probe /><Summary /></MemoryRouter>
    </I18nextProvider>,
  );
}

const at = () => screen.getByTestId('at');

function stampMia() {
  useGuestCardStore.getState().setProfile({ name: 'Mia', birthYear: 2015, birthMonth: 3, gender: 'Female' });
  useGuestCardStore.getState().setValue('height', '148', '2026-12-01');
  useGuestCardStore.getState().setValue('weight', '38', '2026-12-02');
  useGuestCardStore.getState().setNotation('wing_span', 'NotSure', '2026-12-03');
  useGuestCardStore.getState().setValue('long_jump', '162', '2026-12-04');
}

/** A backend with the given athletes; CreateAthlete adds "Mia" (id new-id); SaveAthleteValues answers or fails per `failSaves`. */
function backend(existing = [] as typeof leo[], failSaves = { n: 0 }) {
  const list = [...existing];
  return {
    list,
    spy: mockCommands({
      'athletes/getAthletes': () => athletesResponse(list),
      'athletes/createAthlete': () => {
        const created = { ...athleteDto(mia, { id: 'new-id', name: 'Mia', birthMonth: 3 }) };
        list.push({ athlete: created, latest: { valuesCount: 0, notationsCount: 0, sharpness: 0, lastHeightOn: null, openCombineDayRequestOn: null } });
        return created;
      },
      'athletes/saveAthleteValues': (body) => {
        if (failSaves.n > 0) { failSaves.n -= 1; throw httpError(500); }
        return valuesResponse(String(body.athleteId));
      },
      'athletes/getAthleteValues': (body) => valuesResponse(String(body.athleteId)),
      'athletes/evaluateAthlete': (body) => evaluationResponse(String(body.athleteId)),
    }),
  };
}

/** What G4's form does: CreateAthlete through the store, with the card's values. */
function formCreates() {
  openAdd.mockImplementation(async (initial) => useAthleteStore.getState().createAthlete({
    name: initial?.name ?? 'Mia', birthYear: initial?.birthYear as number, birthMonth: initial?.birthMonth as number,
    gender: initial?.gender as 'Female', colour: 'red', plays: [],
  }, 'placeholder'));
}

async function signedIn(account: TestAccount = 'parent') {
  setAccount(account);
  useAthleteStore.getState().startSession({ parentUserId: 'parent-a', active: true });
}

beforeEach(() => {
  setClock(() => new Date(2026, 11, 7, 12));
  localStorage.clear();
  sessionStorage.clear();
  useGuestCardStore.getState().clear();
  useGuestCardStore.setState({ welcomeSeen: true, createdAt: null, updatedAt: null });
  useMeasuresStore.setState({ status: 'ready', measures: DESIGN_MEASURES, error: null });
  useAthleteEditorStore.setState({ request: null, inlineAdd: 1, toast: null });
  resetImportRun();
  resetImportUi();
  openAdd.mockReset();
});
afterEach(() => { cleanup(); resetClock(); vi.restoreAllMocks(); });

describe('no athlete yet (path 1): the card becomes the first athlete', () => {
  it('opens G4\'s form with the card and navigate:false, then saves the values with their dates, clears the card, thanks, and goes to the scorecard', async () => {
    stampMia();
    const { spy } = backend();
    formCreates();
    await signedIn();
    renderAt('/family');

    expect(await screen.findByText('Mia’s card is saved')).toBeInTheDocument();
    expect(openAdd).toHaveBeenCalledTimes(1);
    expect(openAdd).toHaveBeenCalledWith({ name: 'Mia', birthMonth: 3, birthYear: 2015, gender: 'Female' }, { navigate: false });
    expect(bodiesFor(spy, 'athletes/createAthlete')).toHaveLength(1);
    const saves = bodiesFor(spy, 'athletes/saveAthleteValues');
    expect(saves).toHaveLength(1);
    expect(saves[0]).toEqual({
      athleteId: 'new-id',
      values: [
        { measure: 'height', value: '148', notation: null, measuredOn: '2026-12-01' },
        { measure: 'weight', value: '38', notation: null, measuredOn: '2026-12-02' },
        { measure: 'wing_span', value: null, notation: 'NotSure', measuredOn: '2026-12-03' },
        { measure: 'long_jump', value: '162', notation: null, measuredOn: '2026-12-04' },
      ],
    });
    // Age, gender and facility measures never go.
    expect(JSON.stringify(saves[0])).not.toMatch(/"age"|"gender"|shuttle|"throw"|"kick"/);
    expect(useGuestCardStore.getState().hasCard()).toBe(false);
    expect(screen.getByText('3 boxes are on her scorecard.')).toBeInTheDocument();
    expect(useAthleteStore.getState().selectedAthleteId).toBe('new-id');
    await waitFor(() => expect(at()).toHaveAttribute('data-path', '/scorecard'));
  });

  it('goes to /combine-day?a=<id> for intent=combine-day (an id, never a name)', async () => {
    stampMia();
    backend();
    formCreates();
    rememberImportContext({ next: '/combine-day', intent: 'combine-day' });
    await signedIn();
    renderAt('/family');
    await waitFor(() => expect(at()).toHaveAttribute('data-path', '/combine-day'));
    expect(at()).toHaveAttribute('data-search', '?a=new-id');
    expect(sessionStorage.getItem(IMPORT_CONTEXT_KEY)).toBeNull();
  });

  it('intent=add-athlete opens Add athlete again for the second child', async () => {
    stampMia();
    backend();
    formCreates();
    rememberImportContext({ next: '/family', intent: 'add-athlete' });
    await signedIn();
    renderAt('/family');
    await screen.findByText('Mia’s card is saved');
    await waitFor(() => expect(openAdd).toHaveBeenCalledTimes(2));
    expect(openAdd).toHaveBeenLastCalledWith();
    expect(at()).toHaveAttribute('data-path', '/family');
  });

  it('a cancelled form keeps the card, and asks again only at the next sign-in', async () => {
    stampMia();
    backend();
    openAdd.mockResolvedValue(null);
    await signedIn();
    const first = renderAt('/family');
    await waitFor(() => expect(openAdd).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(sessionStorage.getItem(IMPORT_DEFERRED_KEY)).toBe('1'));
    expect(useGuestCardStore.getState().name).toBe('Mia');
    expect(screen.queryByText('Mia’s card is saved')).toBeNull();
    first.unmount();
    renderAt('/family');
    await act(async () => { await Promise.resolve(); });
    expect(openAdd).toHaveBeenCalledTimes(1);

    // A new sign-in remembers where the parent is going and so asks again.
    rememberImportContext({ next: null, intent: null });
    expect(sessionStorage.getItem(IMPORT_DEFERRED_KEY)).toBeNull();
  });

  it('does nothing for a guest, for staff, without a card, or on a page that has no shell', async () => {
    backend();
    formCreates();
    stampMia();
    setAccount('guest');
    const guest = renderAt('/family');
    await act(async () => { await Promise.resolve(); });
    guest.unmount();
    await signedIn('staff');
    const staff = renderAt('/family');
    await act(async () => { await Promise.resolve(); });
    staff.unmount();
    await signedIn();
    const wayIn = renderAt('/sign-up');
    await act(async () => { await Promise.resolve(); });
    wayIn.unmount();
    useGuestCardStore.getState().clear();
    renderAt('/family');
    await act(async () => { await Promise.resolve(); });
    expect(openAdd).not.toHaveBeenCalled();
  });
});

describe('a failed save (path 4)', () => {
  it('keeps the card, offers Retry, and a retry never creates a second athlete', async () => {
    stampMia();
    const { spy } = backend([], { n: 1 });
    formCreates();
    await signedIn();
    const user = userEvent.setup();
    renderAt('/family');

    const banner = await screen.findByTestId('import-failed');
    expect(banner).toHaveTextContent('Couldn’t save Mia’s card.');
    expect(banner).toHaveTextContent('It is still on this device.');
    expect(useGuestCardStore.getState()).toMatchObject({ name: 'Mia', importedAthleteId: 'new-id' });
    expect(useGuestCardStore.getState().values.height?.value).toBe('148');

    await user.click(within(banner).getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Mia’s card is saved')).toBeInTheDocument();
    expect(screen.queryByTestId('import-failed')).toBeNull();
    expect(bodiesFor(spy, 'athletes/createAthlete')).toHaveLength(1);
    expect(openAdd).toHaveBeenCalledTimes(1);
    expect(bodiesFor(spy, 'athletes/saveAthleteValues')).toHaveLength(2);
    expect(useGuestCardStore.getState().hasCard()).toBe(false);
  });

  it('is not asked again by itself while the banner is up', async () => {
    stampMia();
    const { spy } = backend([], { n: 5 });
    formCreates();
    await signedIn();
    renderAt('/family');
    await screen.findByTestId('import-failed');
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(bodiesFor(spy, 'athletes/saveAthleteValues')).toHaveLength(1);
  });
});

describe('the account already has athletes (path 2)', () => {
  it('asks first; "Save as new athlete" opens the add dialog with the card', async () => {
    stampMia();
    backend([leo, ava]);
    formCreates();
    await signedIn();
    const user = userEvent.setup();
    renderAt('/scorecard');

    const dialog = await screen.findByRole('dialog', { name: 'Save Mia’s card?' });
    expect(within(dialog).getByText('You filled a card for Mia on this device. Save it as a new athlete?')).toBeInTheDocument();
    expect(within(dialog).getByText(/3 boxes: Height, Weight, Long jump\. You’ll confirm her name, birth month and the consent line first\./)).toBeInTheDocument();
    expect(openAdd).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Save as new athlete' }));
    await screen.findByText('Mia’s card is saved');
    expect(openAdd).toHaveBeenCalledWith(expect.objectContaining({ name: 'Mia' }), { navigate: false });
    expect(useGuestCardStore.getState().hasCard()).toBe(false);
  });

  it('"Discard card" clears it; nothing is created', async () => {
    stampMia();
    backend([leo, ava]);
    await signedIn();
    const user = userEvent.setup();
    renderAt('/scorecard');
    await user.click(within(await screen.findByRole('dialog', { name: 'Save Mia’s card?' })).getByRole('button', { name: 'Discard card' }));
    await waitFor(() => expect(useGuestCardStore.getState().hasCard()).toBe(false));
    expect(openAdd).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('"Decide later" keeps the card, and the dialog does not come back until the next sign-in', async () => {
    stampMia();
    backend([leo, ava]);
    await signedIn();
    const user = userEvent.setup();
    const view = renderAt('/scorecard');
    await user.click(within(await screen.findByRole('dialog', { name: 'Save Mia’s card?' })).getByRole('button', { name: 'Decide later' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(useGuestCardStore.getState().name).toBe('Mia');
    view.unmount();
    renderAt('/standings');
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('at 10 athletes it says so, with Keep for later and Discard card, and never opens the form', async () => {
    stampMia();
    const ten = Array.from({ length: 10 }, (_, i) => ({ ...ava, athlete: { ...ava.athlete!, id: `kid-${i}`, name: `Kid${i}` } }));
    backend(ten as typeof leo[]);
    await signedIn();
    const user = userEvent.setup();
    renderAt('/scorecard');
    const dialog = await screen.findByRole('dialog', { name: 'Save Mia’s card?' });
    expect(within(dialog).getByText('You have 10 athletes. Delete one on Family to save this card.')).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Save as new athlete' })).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: 'Keep for later' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(useGuestCardStore.getState().name).toBe('Mia');
    expect(openAdd).not.toHaveBeenCalled();
  });
});

describe('the way-in hooks', () => {
  it('the sign-in pages are told about the card: its name and the filled boxes in scorecard order', async () => {
    stampMia();
    setAccount('guest');
    renderAt('/sign-up');
    expect(screen.getByTestId('summary')).toHaveTextContent('Mia|Height,Weight,Long jump');
    act(() => useGuestCardStore.getState().setValue('somatotype', 'Mesomorph', '2026-12-05'));
    expect(screen.getByTestId('summary')).toHaveTextContent('Mia|Height,Weight,Body type,Long jump');
    act(() => { useGuestCardStore.getState().clear(); });
    expect(screen.getByTestId('summary')).toHaveTextContent('none');
  });

  it('after sign-up with a card: the intent and next are remembered and the parent goes to Family', async () => {
    stampMia();
    setAccount('guest');
    renderAt('/sign-up');
    const navigate = vi.fn();
    const handled = await runAfterSignUp({ next: '/combine-day', intent: 'combine-day', navigate });
    expect(handled).toBe(true);
    expect(navigate).toHaveBeenCalledWith('/family', { replace: true });
    expect(JSON.parse(sessionStorage.getItem(IMPORT_CONTEXT_KEY) as string)).toEqual({ next: '/combine-day', intent: 'combine-day' });
    // No name anywhere in what is kept.
    expect(sessionStorage.getItem(IMPORT_CONTEXT_KEY)).not.toContain('Mia');
  });

  it('after sign-up without a card: next is honoured, otherwise the default (not handled)', async () => {
    setAccount('guest');
    renderAt('/sign-up');
    const navigate = vi.fn();
    expect(await runAfterSignUp({ next: '/standings', navigate })).toBe(true);
    expect(navigate).toHaveBeenCalledWith('/standings', { replace: true });
    expect(await runAfterSignUp({ next: null, navigate })).toBe(false);
    expect(sessionStorage.getItem(IMPORT_CONTEXT_KEY)).toBeNull();
  });

  it('after sign-in with a card: remembers next and intent, leaves the navigation to the page', async () => {
    stampMia();
    setAccount('guest');
    renderAt('/sign-in');
    const navigate = vi.fn();
    expect(await runAfterSignIn({ next: '/growth', intent: 'growth', navigate })).toBe(false);
    expect(navigate).not.toHaveBeenCalled();
    expect(JSON.parse(sessionStorage.getItem(IMPORT_CONTEXT_KEY) as string)).toEqual({ next: '/growth', intent: 'growth' });
  });
});
