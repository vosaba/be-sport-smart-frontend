import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { resetClock, setClock } from '../../../domain/clock';
import { AthleteSourceProvider } from '../../../stores/athleteSource';
import { useMeasuresStore } from '../../../stores/MeasuresStore';
import { useSportCatalogStore } from '../../../stores/SportCatalogStore';
import { mockCommands } from '../../../test/apiMock';
import { athletesResponse, ava, leo, mia } from '../../../test/athleteFixtures';
import { rankedFor } from '../../../test/catalogueFixture';
import i18nForTests from '../../../test/i18nForTests';
import { makeAthleteSource } from '../../../test/makeAthleteSource';
import { setAccount, startParentSession } from '../../../test/sessions';
import { DESIGN_MEASURES, MIA, MIA_LATEST, results } from '../../scorecard/__fixtures__/designStates';
import { ScorecardPage } from '../../scorecard/ScorecardPage';

import { AthleteEditorHost } from './AthleteEditorHost';
import { resetAthleteEditor } from './athleteEditorStore';

// G4-C3: Event S's "Edit profile" on the Scorecard opens "Edit Mia" for the current athlete (G4 acceptance: August
// 2015, Girl, volleyball, red; blue and green show L and A and can't be picked); Escape closes and focus returns.

vi.mock('../../../i18', () => import('../../../test/i18nForTests'));
vi.mock('../../../pages/EvaluationDashboard', () => ({ default: () => <div data-testid="old-dashboard" /> }));
vi.mock('../../../helpers/evaluationErrorHelpers', () => ({ notifyEvaluationFailed: vi.fn() }));

beforeEach(() => {
  setClock(() => new Date(2026, 11, 5, 12));
  window.matchMedia = ((query: string) => ({
    matches: false, media: query, onchange: null, addListener: () => undefined, removeListener: () => undefined,
    addEventListener: () => undefined, removeEventListener: () => undefined, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
  useMeasuresStore.setState({ status: 'ready', measures: DESIGN_MEASURES, error: null });
  useSportCatalogStore.getState().reset();
  resetAthleteEditor();
});

afterEach(() => {
  cleanup();
  resetAthleteEditor();
  resetClock();
  useMeasuresStore.getState().reset();
  vi.restoreAllMocks();
});

it('"Edit profile" opens "Edit Mia" with her profile; Cancel changes nothing; Escape closes and focus returns', async () => {
  const spy = mockCommands({ 'athletes/getAthletes': () => athletesResponse([leo, mia, ava]) });
  setAccount('parent');
  await startParentSession();
  const source = makeAthleteSource({ athleteId: MIA.id, athlete: MIA, latest: MIA_LATEST, results: results({ ...rankedFor({ volleyball: 1.71 }, MIA.plays) }) });
  render(
    <I18nextProvider i18n={i18nForTests}>
      <MemoryRouter initialEntries={['/scorecard']}>
        <AthleteSourceProvider source={source}><ScorecardPage /></AthleteSourceProvider>
        <AthleteEditorHost />
      </MemoryRouter>
    </I18nextProvider>,
  );
  const user = userEvent.setup();
  const edit = screen.getByRole('button', { name: 'Edit profile' });
  await user.click(edit);

  const dialog = await screen.findByRole('dialog', { name: 'Edit Mia' });
  expect(within(dialog).getByRole('textbox', { name: 'Name' })).toHaveValue('Mia');
  expect(within(dialog).getByRole('combobox', { name: 'Birth month' })).toHaveDisplayValue('August');
  expect(within(dialog).getByRole('combobox', { name: 'Birth year' })).toHaveValue('2015');
  expect(within(dialog).getByRole('button', { name: 'Girl' })).toHaveAttribute('aria-pressed', 'true');
  expect(within(dialog).getByText('Volleyball')).toBeInTheDocument();
  const colour = within(dialog).getByRole('group', { name: 'Colour' });
  expect(within(colour).getByRole('button', { name: 'Red' })).toHaveAttribute('aria-pressed', 'true');
  expect(within(colour).getByRole('img', { name: 'Blue, taken by Leo' })).toHaveTextContent('L');
  expect(within(colour).getByRole('img', { name: 'Green, taken by Ava' })).toHaveTextContent('A');

  await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(spy.mock.calls.some(([url]) => url === 'athletes/updateAthlete')).toBe(false);
  await waitFor(() => expect(edit).toHaveFocus());

  await user.click(edit);
  await screen.findByRole('dialog', { name: 'Edit Mia' });
  await act(async () => { await user.keyboard('{Escape}'); });
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  await waitFor(() => expect(edit).toHaveFocus());
});
