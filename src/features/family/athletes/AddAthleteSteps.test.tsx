import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Athlete } from '../../../domain/athlete';
import { resetClock, setClock } from '../../../domain/clock';
import { useMeasuresStore } from '../../../stores/MeasuresStore';
import { useSportCatalogStore } from '../../../stores/SportCatalogStore';
import { bodiesFor, httpError } from '../../../test/apiMock';
import { leo, mia } from '../../../test/athleteFixtures';

import { openAdd, openEdit, resetAthleteEditor } from './athleteEditorStore';
import { act, addSport, api, fillWho, patchStates, renderHost, setMeasures, setPhone, startWith } from './editorTestKit';

// G4-C4: Add athlete on the phone as three steps under a mini card (design B phone 1 to 3), against a mocked API.

vi.mock('../../../i18', () => import('../../../test/i18nForTests'));

beforeEach(() => {
  localStorage.clear();
  setClock(() => new Date(2026, 11, 5, 12));
  setPhone(true);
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

async function openSteps() {
  let promise!: Promise<Athlete | null>;
  act(() => { promise = openAdd(); });
  const dialog = await screen.findByRole('dialog', { name: 'Add athlete' });
  return { promise, dialog };
}

const mini = () => screen.getByTestId('athlete-mini-card');
const steps = () => screen.getByRole('list', { name: 'Steps' });
const current = () => within(steps()).getAllByRole('listitem').find((li) => li.getAttribute('aria-current') === 'step')?.textContent;
const button = (name: string | RegExp) => screen.getByRole('button', { name });

describe('the three steps', () => {
  it('Next stays off until the step is valid; Back keeps the values; Save on step 3 sends one CreateAthlete', async () => {
    const spy = api();
    await startWith([leo]);
    renderHost();
    const user = userEvent.setup();
    const { promise, dialog } = await openSteps();

    // Step 1 "Who": name, birth, gender only.
    expect(within(steps()).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['1Who', '2Plays and colour', '3Consent']);
    expect(current()).toBe('1Who');
    expect(within(dialog).queryByRole('button', { name: 'Add a sport' })).toBeNull();
    expect(within(dialog).queryByRole('checkbox')).toBeNull();
    expect(within(dialog).queryByRole('button', { name: 'Back' })).toBeNull();
    expect(button('Next: plays and colour')).toBeDisabled();
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Noah');
    expect(button('Next: plays and colour')).toBeDisabled();
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Birth month' }), '3');
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Birth year' }), '2020');
    expect(button('Next: plays and colour')).toBeDisabled();
    await user.click(button('Boy'));
    await waitFor(() => expect(button('Next: plays and colour')).toBeEnabled());
    expect(mini()).toHaveTextContent('Noah');
    expect(mini()).toHaveTextContent('6 · Boy');
    expect(patchStates(mini().parentElement as HTMLElement)).toContain('S:earned');

    // Step 2 "Plays and colour"; focus goes to the step's heading.
    await user.click(button('Next: plays and colour'));
    expect(current()).toBe('2Plays and colour');
    expect(screen.getByRole('heading', { name: 'Step 2 of 3: Plays and colour' })).toHaveFocus();
    expect(within(steps()).getAllByRole('listitem')[0]).toHaveTextContent('Who, done');
    expect(within(dialog).queryByRole('textbox', { name: 'Name' })).toBeNull();
    expect(screen.getByText('Sports this athlete plays now, each with a position if you know it. They are marked in the standings.')).toBeInTheDocument();
    expect(screen.getByText('Marks this athlete’s cards and entry slips, so you always see whose box you are filling.')).toBeInTheDocument();
    await addSport(user, dialog, 'Soccer');
    expect(button('Next: consent')).toBeEnabled();

    // Back keeps the values.
    await user.click(button('Back'));
    expect(current()).toBe('1Who');
    expect(within(dialog).getByRole('textbox', { name: 'Name' })).toHaveValue('Noah');
    expect(within(dialog).getByRole('combobox', { name: 'Birth month' })).toHaveValue('3');
    expect(button('Boy')).toHaveAttribute('aria-pressed', 'true');
    await user.click(button('Next: plays and colour'));
    expect(within(dialog).getByText('Soccer')).toBeInTheDocument();
    await user.click(within(within(dialog).getByRole('group', { name: 'Colour' })).getByRole('button', { name: 'Purple' }));
    await user.click(button('Next: consent'));

    // Step 3 "Consent": the note with the server's points; Save off until the box is ticked.
    expect(current()).toBe('3Consent');
    expect(dialog).toHaveTextContent('Saving fills Event S. Age and gender are worth 16 sharpness points, and Noah earns the S patch.');
    expect(button('Save athlete')).toBeDisabled();
    await user.click(within(dialog).getByRole('checkbox', { name: /parent or guardian/ }));
    await waitFor(() => expect(button('Save athlete')).toBeEnabled());
    await user.click(button('Save athlete'));

    expect(await promise).toMatchObject({ id: 'noah-id', name: 'Noah' });
    expect(bodiesFor(spy, 'athletes/createAthlete')).toEqual([{
      name: 'Noah', birthYear: 2020, birthMonth: 3, gender: 'Male', colour: 'purple', plays: [{ sport: 'soccer', position: null }], consentVersion: 'placeholder',
    }]);
  });

  it('the mini card repaints with the colour, and reads “Your athlete” and “age and gender appear here” while empty', async () => {
    api();
    await startWith([leo]);
    renderHost();
    const user = userEvent.setup();
    const { dialog } = await openSteps();
    expect(mini()).toHaveTextContent('Your athlete');
    expect(mini()).toHaveTextContent('age and gender appear here');
    expect(mini().querySelector('.vh-av')).toHaveTextContent(/^\?$/);
    expect(mini().style.getPropertyValue('--kc')).toBe('var(--athlete-red)'); // Leo has blue: the first free is red
    await fillWho(user, dialog);
    await user.click(button('Next: plays and colour'));
    await user.click(within(within(dialog).getByRole('group', { name: 'Colour' })).getByRole('button', { name: 'Teal' }));
    expect(mini().style.getPropertyValue('--kc')).toBe('var(--athlete-teal)');
    expect(mini()).toHaveAccessibleName('Noah. 6 · Boy. Patches earned: S.');
  });

  it('Enter on step 1 moves on only when the step is valid; it never saves early', async () => {
    const spy = api();
    await startWith([leo]);
    renderHost();
    const user = userEvent.setup();
    const { dialog } = await openSteps();
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Noah{Enter}');
    expect(current()).toBe('1Who');
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Birth month' }), '3');
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Birth year' }), '2020');
    await user.click(button('Boy'));
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), '{Enter}');
    expect(current()).toBe('2Plays and colour');
    expect(bodiesFor(spy, 'athletes/createAthlete')).toHaveLength(0);
  });

  it('a refused save shows the server’s message on step 3; the values stay', async () => {
    api({ 'athletes/createAthlete': () => { throw httpError(400, { code: 'AgeOutOfRange', errorData: { minAge: '5', maxAge: '18' } }); } });
    await startWith([leo]);
    renderHost();
    const user = userEvent.setup();
    const { dialog } = await openSteps();
    await fillWho(user, dialog);
    await user.click(button('Next: plays and colour'));
    await user.click(button('Next: consent'));
    await user.click(within(dialog).getByRole('checkbox', { name: /parent or guardian/ }));
    await user.click(button('Save athlete'));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('The rankings cover ages 5 to 18. Check the birth month and year.');
    expect(current()).toBe('3Consent');
    await user.click(button('Back'));
    await user.click(button('Back'));
    expect(within(dialog).getByRole('textbox', { name: 'Name' })).toHaveValue('Noah');
  });
});

it('phone edit stays C3’s single sheet (no steps)', async () => {
  api();
  await startWith([leo, mia]);
  renderHost();
  act(() => { void openEdit('mia-id'); });
  const dialog = await screen.findByRole('dialog', { name: 'Edit Mia' });
  expect(within(dialog).queryByRole('list', { name: 'Steps' })).toBeNull();
  expect(within(dialog).getByRole('textbox', { name: 'Name' })).toBeInTheDocument();
  expect(within(dialog).getByRole('button', { name: 'Add a sport' })).toBeInTheDocument();
  expect(within(dialog).getByRole('button', { name: 'Save changes' })).toBeInTheDocument();
  expect(screen.queryByTestId('athlete-card-preview')).toBeNull();
});
