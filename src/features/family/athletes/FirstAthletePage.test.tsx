import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Athlete } from '../../../domain/athlete';
import { resetClock, setClock } from '../../../domain/clock';
import { useMeasuresStore } from '../../../stores/MeasuresStore';
import { useSportCatalogStore } from '../../../stores/SportCatalogStore';
import { bodiesFor, httpError } from '../../../test/apiMock';
import { mia } from '../../../test/athleteFixtures';

import { openAdd, resetAthleteEditor, useAthleteEditorStore } from './athleteEditorStore';
import {
  act, addSport, api, fillWho, pathIs, patchStates, preview, previewCard, renderApp, setMeasures, setPhone, startWith, store,
} from './editorTestKit';

// G4-C4: "Name your first athlete" on /family for a parent with no athlete, and how it serves openAdd (01-base
// cross-group contract; G6's guest-card import calls openAdd(values, { navigate: false })). Real AthleteStore and
// editor store against a mocked API; fixed clock 5 Dec 2026.

vi.mock('../../../i18', () => import('../../../test/i18nForTests'));

beforeEach(() => {
  localStorage.clear();
  setClock(() => new Date(2026, 11, 5, 12));
  setPhone(false);
  setMeasures();
  resetAthleteEditor();
  useSportCatalogStore.getState().reset();
});

afterEach(() => {
  cleanup();
  resetAthleteEditor();
  resetClock();
  useMeasuresStore.getState().reset();
  vi.restoreAllMocks();
});

const page = () => screen.getByRole('form', { name: 'Your first athlete' });
const saveButton = () => within(page()).getByRole('button', { name: 'Save athlete' });

async function fillAndSave(user: ReturnType<typeof userEvent.setup>) {
  await fillWho(user, page());
  await addSport(user, page(), 'Soccer');
  await user.click(within(page()).getByRole('checkbox', { name: /parent or guardian/ }));
  await waitFor(() => expect(saveButton()).toBeEnabled());
  await user.click(saveButton());
}

describe('when it shows', () => {
  it('on /family with zero athletes: the intro, three ticks, the form inline with the empty preview; Save off until name, birth, gender and consent', async () => {
    api();
    await startWith([]);
    renderApp();
    const user = userEvent.setup();
    expect(await screen.findByRole('heading', { level: 1, name: 'Name your first athlete' })).toBeInTheDocument();
    expect(screen.getByText('One card per child. Start with a name and a birth month; the scorecard opens with Event S already stamped.')).toBeInTheDocument();
    for (const tick of ['Age and gender fill themselves from here.', 'Add another athlete later, in Family.', 'A nickname is fine. Names never appear in web addresses.']) {
      expect(screen.getByText(tick)).toBeInTheDocument();
    }
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(previewCard().querySelector('.vh-av')).toHaveTextContent(/^\?$/);
    expect(previewCard()).toHaveTextContent('Your athlete');
    expect(previewCard()).toHaveTextContent('Age and gender appear here');
    expect(previewCard()).toHaveTextContent('0/100');
    expect(previewCard()).toHaveTextContent('No sports yet');
    expect(patchStates(preview())).toBe('S:todo M:todo A:todo R:todo T:todo');
    // No colour taken yet: the first is preselected.
    expect(within(preview()).getByRole('button', { name: 'Blue' })).toHaveAttribute('aria-pressed', 'true');
    // The ticks say it, so the desktop form drops the name hint (design B).
    expect(screen.queryByText(/It shows on the cards and never in a web address/)).toBeNull();

    expect(saveButton()).toBeDisabled();
    await fillWho(user, page());
    expect(saveButton()).toBeDisabled();
    expect(patchStates(preview())).toBe('S:earned M:todo A:todo R:todo T:todo');
    expect(previewCard()).toHaveTextContent('16/100');
    await user.click(within(page()).getByRole('checkbox', { name: /parent or guardian/ }));
    await waitFor(() => expect(saveButton()).toBeEnabled());
  });

  it('not with one athlete (the Profile shows), and not when GetAthletes failed (Try again)', async () => {
    api();
    await startWith([mia]);
    const first = renderApp();
    expect(await screen.findByRole('heading', { level: 1, name: 'Mia’s profile' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Name your first athlete' })).toBeNull();
    first.unmount();

    api({ 'athletes/getAthletes': () => { throw httpError(500); } });
    await startWith([]);
    renderApp();
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Name your first athlete' })).toBeNull();
    expect(screen.queryByRole('form', { name: 'Your first athlete' })).toBeNull();
  });
});

describe('saving', () => {
  it('without a pending call: one CreateAthlete, then the new athlete is selected and the parent lands on its scorecard', async () => {
    const spy = api();
    await startWith([]);
    renderApp();
    const user = userEvent.setup();
    await screen.findByRole('form', { name: 'Your first athlete' });
    await fillAndSave(user);
    await pathIs('/scorecard');
    expect(bodiesFor(spy, 'athletes/createAthlete')).toEqual([{
      name: 'Noah', birthYear: 2020, birthMonth: 3, gender: 'Male', colour: 'blue', plays: [{ sport: 'soccer', position: null }], consentVersion: 'placeholder',
    }]);
    expect(store().selectedAthleteId).toBe('noah-id');
    expect(store().lastSwitch).toMatchObject({ source: 'link', athleteId: 'noah-id' });
  });

  it('openAdd(values) with zero athletes on /family: no dialog, the page is prefilled, and its save resolves the same promise and navigates', async () => {
    api();
    await startWith([]);
    renderApp();
    const user = userEvent.setup();
    await screen.findByRole('form', { name: 'Your first athlete' });
    let promise!: Promise<Athlete | null>;
    act(() => { promise = openAdd({ name: 'Noah', birthMonth: 3, birthYear: 2020, gender: 'Male', colour: 'teal' }); });
    expect(useAthleteEditorStore.getState().request).toMatchObject({ kind: 'add', served: 'inline' });
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(within(page()).getByRole('textbox', { name: 'Name' })).toHaveValue('Noah'));
    expect(within(page()).getByRole('combobox', { name: 'Birth month' })).toHaveValue('3');
    expect(within(preview()).getByRole('button', { name: 'Teal' })).toHaveAttribute('aria-pressed', 'true');
    expect(previewCard()).toHaveTextContent('6 · Boy · born March 2020');

    await user.click(within(page()).getByRole('checkbox', { name: /parent or guardian/ }));
    await waitFor(() => expect(saveButton()).toBeEnabled());
    await user.click(saveButton());
    expect(await promise).toMatchObject({ id: 'noah-id', name: 'Noah', colour: 'teal' });
    await pathIs('/scorecard');
    expect(store().lastSwitch).toMatchObject({ source: 'link', athleteId: 'noah-id' });
    expect(useAthleteEditorStore.getState().request).toBeNull();
  });

  it('G6’s call, openAdd(initialValues, { navigate: false }), against the real store: resolves with the athlete, stays on /family (now the Profile), selects nothing, no toast', async () => {
    api();
    await startWith([]);
    renderApp();
    const user = userEvent.setup();
    await screen.findByRole('form', { name: 'Your first athlete' });
    let promise!: Promise<Athlete | null>;
    act(() => { promise = openAdd({ name: 'Noah', birthMonth: 3, birthYear: 2020, gender: 'Male', plays: [{ sport: 'soccer', position: null }] }, { navigate: false }); });
    await waitFor(() => expect(within(page()).getByRole('textbox', { name: 'Name' })).toHaveValue('Noah'));
    expect(previewCard()).toHaveTextContent('Plays soccer');
    await user.click(within(page()).getByRole('checkbox', { name: /parent or guardian/ }));
    await waitFor(() => expect(saveButton()).toBeEnabled());
    await user.click(saveButton());

    expect(await promise).toMatchObject({ id: 'noah-id', name: 'Noah', plays: [{ sport: 'soccer', position: null }] });
    await pathIs('/family');
    expect(await screen.findByRole('heading', { level: 1, name: 'Noah’s profile' })).toBeInTheDocument();
    expect(store().lastSwitch).toBeNull();
    expect(screen.queryByText(/^Now showing/)).toBeNull();
    expect(useAthleteEditorStore.getState().toast).toBeNull();
  });

  it('leaving the page unsaved resolves the pending call with null', async () => {
    api();
    await startWith([]);
    const view = renderApp();
    await screen.findByRole('form', { name: 'Your first athlete' });
    let promise!: Promise<Athlete | null>;
    act(() => { promise = openAdd({ name: 'Noah' }); });
    expect(useAthleteEditorStore.getState().request).toMatchObject({ served: 'inline' });
    view.unmount();
    expect(await promise).toBeNull();
    expect(useAthleteEditorStore.getState()).toMatchObject({ request: null, inlineAdd: 0 });
  });

  it('a refused save shows the server’s message at the top of the form; nothing navigates', async () => {
    api({ 'athletes/createAthlete': () => { throw httpError(400, { code: 'AgeOutOfRange', errorData: { minAge: '5', maxAge: '18' } }); } });
    await startWith([]);
    renderApp();
    const user = userEvent.setup();
    await screen.findByRole('form', { name: 'Your first athlete' });
    await fillAndSave(user);
    expect(await within(page()).findByRole('alert')).toHaveTextContent('The rankings cover ages 5 to 18. Check the birth month and year.');
    await pathIs('/family');
    expect(within(page()).getByRole('textbox', { name: 'Name' })).toHaveValue('Noah');
  });
});

describe('phone', () => {
  it('the three steps are the page (no dialog), with the name hint; saving lands on the scorecard', async () => {
    setPhone(true);
    const spy = api();
    await startWith([]);
    renderApp();
    const user = userEvent.setup();
    expect(await screen.findByRole('heading', { level: 1, name: 'Name your first athlete' })).toBeInTheDocument();
    const form = screen.getByRole('form', { name: 'Your first athlete' });
    expect(within(form).getByRole('list', { name: 'Steps' })).toBeInTheDocument();
    expect(within(form).getByTestId('athlete-mini-card')).toHaveTextContent('Your athlete');
    expect(within(form).getByText('A first name or a nickname. It shows on the cards and never in a web address.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByTestId('athlete-card-preview')).toBeNull();

    await fillWho(user, form);
    await user.click(within(form).getByRole('button', { name: 'Next: plays and colour' }));
    await user.click(within(form).getByRole('button', { name: 'Next: consent' }));
    await user.click(within(form).getByRole('checkbox', { name: /parent or guardian/ }));
    await waitFor(() => expect(within(form).getByRole('button', { name: 'Save athlete' })).toBeEnabled());
    await user.click(within(form).getByRole('button', { name: 'Save athlete' }));
    await pathIs('/scorecard');
    expect(bodiesFor(spy, 'athletes/createAthlete')).toHaveLength(1);
  });
});
