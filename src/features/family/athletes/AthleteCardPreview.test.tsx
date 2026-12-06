import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Athlete } from '../../../domain/athlete';
import { resetClock, setClock } from '../../../domain/clock';
import { useMeasuresStore } from '../../../stores/MeasuresStore';
import { useSportCatalogStore } from '../../../stores/SportCatalogStore';
import { ava, leo, mia } from '../../../test/athleteFixtures';
import { DESIGN_MEASURES } from '../../scorecard/__fixtures__/designStates';

import { openAdd, openEdit, resetAthleteEditor } from './athleteEditorStore';
import {
  act, addSport, api, fillWho, patchStates, preview, previewCard, renderHost, setMeasures, setPhone, startWith,
} from './editorTestKit';

// G4-C4: design B's live card beside the form on desktop, against a mocked API (fixed clock: 5 Dec 2026).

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

async function openAddDialog() {
  let promise!: Promise<Athlete | null>;
  act(() => { promise = openAdd(); });
  return { promise, dialog: await screen.findByRole('dialog', { name: 'Add athlete' }) };
}

const kc = (el: HTMLElement) => el.style.getPropertyValue('--kc');
const swatch = (scope: HTMLElement, name: string) => within(within(scope).getByRole('group', { name: 'Colour' })).getByRole('button', { name });

describe('add: the preview follows the fields', () => {
  it('initial, name, age line, S patch, points from the measure list, plays tags, and the colour picked under the card', async () => {
    api();
    await startWith([leo, mia, ava]);
    renderHost();
    const user = userEvent.setup();
    const { dialog } = await openAddDialog();

    // Empty: "?", "Your athlete", no age, S not lit, 0/100, no sports; the first free colour (purple) preselected.
    const p = preview();
    expect(within(p).getByText('Preview · the athlete’s card')).toBeInTheDocument();
    expect(previewCard().querySelector('.vh-av')).toHaveTextContent(/^\?$/);
    expect(previewCard()).toHaveTextContent('Your athlete');
    expect(previewCard()).toHaveTextContent('Age and gender appear here');
    expect(previewCard()).toHaveTextContent('0/100');
    expect(previewCard()).toHaveTextContent('No sports yet');
    expect(patchStates(p)).toBe('S:todo M:todo A:todo R:todo T:todo');
    expect(kc(p)).toBe('var(--athlete-purple)');
    // The colour field lives under the card (not in the form column), with the preview's hint.
    expect(within(p).getByRole('group', { name: 'Colour' })).toBeInTheDocument();
    expect(within(p).getByText('Picked on the card it marks.')).toBeInTheDocument();
    expect(dialog.querySelectorAll('[role="group"][aria-labelledby]').length).toBeGreaterThan(0);
    expect(within(dialog).getAllByRole('group', { name: 'Colour' })).toHaveLength(1);
    expect(p).toHaveTextContent('Saving fills Event S. Age and gender are worth 16 of the 100 sharpness points, and the S patch is earned.');

    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'noah');
    expect(previewCard().querySelector('.vh-av')).toHaveTextContent(/^N$/);
    expect(previewCard()).toHaveTextContent('noah');
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Birth month' }), '3');
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Birth year' }), '2020');
    expect(previewCard()).toHaveTextContent('6 · born March 2020');
    expect(patchStates(p)).toBe('S:todo M:todo A:todo R:todo T:todo');
    expect(previewCard()).toHaveTextContent('0/100');
    await user.click(within(dialog).getByRole('button', { name: 'Boy' }));
    expect(previewCard()).toHaveTextContent('6 · Boy · born March 2020');
    expect(patchStates(p)).toBe('S:earned M:todo A:todo R:todo T:todo');
    expect(previewCard()).toHaveTextContent('16/100');

    await addSport(user, dialog, 'Soccer');
    expect(previewCard()).toHaveTextContent('Plays soccer');
    expect(previewCard()).not.toHaveTextContent('No sports yet');

    await user.click(swatch(p, 'Teal'));
    expect(kc(p)).toBe('var(--athlete-teal)');
    expect((dialog.closest('.MuiDialog-paper') as HTMLElement).style.getPropertyValue('--kc')).toBe('var(--athlete-teal)');

    // Read as one image with a summary; never a live region (nothing is announced while typing).
    expect(previewCard()).toHaveAttribute('role', 'img');
    expect(previewCard()).toHaveAccessibleName('noah. 6 · Boy · born March 2020. Patches earned: S. Sharpness 16 of 100. Plays soccer.');
    expect(dialog.querySelector('[aria-live]')).toBeNull();
  });

  it('the points are the server’s, not the design’s 16 (age 9 + gender 5 here)', async () => {
    useMeasuresStore.setState({ measures: DESIGN_MEASURES.map((m) => (m.name === 'age' ? { ...m, points: 9 } : m.name === 'gender' ? { ...m, points: 5 } : m)) });
    api();
    await startWith([leo]);
    renderHost();
    const user = userEvent.setup();
    const { dialog } = await openAddDialog();
    expect(preview()).toHaveTextContent('Age and gender are worth 14 of the 100 sharpness points');
    await fillWho(user, dialog);
    expect(previewCard()).toHaveTextContent('14/100');
  });

  it('without the measure list the note leaves the number out', async () => {
    useMeasuresStore.setState({ status: 'error', measures: [] });
    api({ 'core/getAvailableMeasures': () => { throw new Error('down'); } });
    await startWith([leo]);
    renderHost();
    await openAddDialog();
    expect(preview()).toHaveTextContent('Saving fills Event S, and the S patch is earned.');
  });

  it('desktop: two columns in a wide dialog; no name hint; the footer is Cancel + Save athlete only', async () => {
    api();
    await startWith([leo]);
    renderHost();
    const { dialog } = await openAddDialog();
    expect(dialog.closest('.MuiDialog-paper')).toHaveClass('af-dlg--wide');
    expect(dialog.querySelector('.af-ab2')).not.toBeNull();
    expect(screen.queryByText(/never in a web address/)).toBeNull();
    // B's shorter plays hint on desktop (the phone keeps "They are marked in the standings.").
    expect(within(dialog).getByText('Sports this athlete plays now, each with a position if you know it.')).toBeInTheDocument();
    const foot = dialog.querySelector('.af-foot') as HTMLElement;
    expect(within(foot).getAllByRole('button').map((b) => b.textContent)).toEqual(['Cancel', 'Save athlete']);
    expect(foot).not.toHaveTextContent('Saving fills');
  });
});

describe('edit: the athlete’s real card', () => {
  it('“Mia’s card” with her real patches and sharpness, the re-rank note; name and colour follow the fields', async () => {
    api();
    await startWith([leo, mia, ava]);
    renderHost();
    const user = userEvent.setup();
    act(() => { void openEdit('mia-id'); });
    const dialog = await screen.findByRole('dialog', { name: 'Edit Mia' });
    const p = preview();
    expect(within(p).getByText('Mia’s card')).toBeInTheDocument();
    // Her stored values (age, gender, height): S earned and M in progress, as on her Family card; 61 from GetAthletes.
    await waitFor(() => expect(patchStates(p)).toBe('S:earned M:part A:todo R:todo T:todo'));
    expect(previewCard()).toHaveTextContent('61/100');
    expect(previewCard()).toHaveTextContent('11 · Girl · born August 2015');
    expect(previewCard()).toHaveTextContent('Plays volleyball');
    expect(p).toHaveTextContent('Changing the birth date or gender re-ranks all 33 sports. The name and the colour change only how the card looks.');
    expect(p).not.toHaveTextContent('Saving fills');
    expect(kc(p)).toBe('var(--athlete-red)');

    const name = within(dialog).getByRole('textbox', { name: 'Name' });
    await user.clear(name);
    await user.type(name, 'Mimi');
    expect(previewCard()).toHaveTextContent('Mimi');
    await user.click(swatch(p, 'Teal'));
    expect(kc(p)).toBe('var(--athlete-teal)');
    // The dialog's top line keeps the athlete's own colour until saved.
    expect((dialog.closest('.MuiDialog-paper') as HTMLElement).style.getPropertyValue('--kc')).toBe('var(--athlete-red)');
    // Still her stored sharpness: the preview never invents points for an edit.
    expect(previewCard()).toHaveTextContent('61/100');
  });
});
