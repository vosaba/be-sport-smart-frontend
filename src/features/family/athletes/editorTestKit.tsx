/* eslint-disable react-refresh/only-export-components -- test helpers, never hot-reloaded */
// Test helpers for the athlete editor's C4 tests (live preview, phone steps, first-athlete page): a small stateful
// mocked server, the session and the clock. Made-up Parker fixtures only. Not a test file itself.
import { act, render, screen, waitFor, within } from '@testing-library/react';
import type userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { expect } from 'vitest';

import type { Measure } from '../../../api/core';
import type { AthleteDto, AthleteSummaryDto } from '../../../api/types';
import { useAthleteStore } from '../../../stores/AthleteStore';
import { useMeasuresStore } from '../../../stores/MeasuresStore';
import { type CommandHandler, mockCommands } from '../../../test/apiMock';
import { athleteDto, athletesResponse, evaluationResponse, valuesResponse } from '../../../test/athleteFixtures';
import i18nForTests from '../../../test/i18nForTests';
import { setAccount, startParentSession } from '../../../test/sessions';
import { DESIGN_MEASURES } from '../../scorecard/__fixtures__/designStates';
import { AppShell } from '../../shell/AppShell';
import { FamilyPage } from '../FamilyPage';

import { AthleteEditorHost } from './AthleteEditorHost';

export function setPhone(phone: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: phone, media: query, onchange: null,
    addListener: () => undefined, removeListener: () => undefined,
    addEventListener: () => undefined, removeEventListener: () => undefined, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

/** The measure list with its B2 `points` (DESIGN_MEASURES: age 10 + gender 6 = the design's 16; home boxes reach 65). */
export function setMeasures(measures: Measure[] = DESIGN_MEASURES) {
  useMeasuresStore.setState({ status: 'ready', measures, error: null });
}

export const noahDto = (over: Partial<AthleteDto> = {}): AthleteDto => ({
  id: 'noah-id', name: 'Noah', birthYear: 2020, birthMonth: 3, gender: 'Male', colour: 'purple', plays: [{ sport: 'soccer', position: null }],
  consentGivenAt: '2026-12-05T10:00:00Z', consentVersion: 'placeholder', createdAt: '2026-12-05T10:00:00Z', updatedAt: '2026-12-05T10:00:00Z', ...over,
});

export const server = { list: [] as AthleteSummaryDto[] };

/** GetAthletes answers what create, update and delete left behind. Returns the spy. */
export function api(overrides: Record<string, CommandHandler> = {}) {
  return mockCommands({
    'athletes/getAthletes': () => athletesResponse(server.list),
    'athletes/getAthleteValues': (b) => valuesResponse(b.athleteId as string),
    'athletes/evaluateAthlete': (b) => evaluationResponse(b.athleteId as string),
    'athletes/createAthlete': (b) => {
      const created = noahDto({ ...(b as Partial<AthleteDto>), id: 'noah-id' });
      server.list = [...server.list, { athlete: created, latest: { valuesCount: 0, notationsCount: 0, sharpness: 16, lastHeightOn: null, openCombineDayRequestOn: null } }];
      return created;
    },
    'athletes/updateAthlete': (b) => {
      const current = server.list.find((s) => s.athlete?.id === b.athleteId) as AthleteSummaryDto;
      const updated = athleteDto(current, { ...(b as Partial<AthleteDto>), id: b.athleteId as string });
      server.list = server.list.map((s) => (s === current ? { ...s, athlete: updated } : s));
      return updated;
    },
    'athletes/deleteAthlete': (b) => {
      server.list = server.list.filter((s) => s.athlete?.id !== b.athleteId);
      return '';
    },
    ...overrides,
  });
}

export async function startWith(athletes: AthleteSummaryDto[]) {
  server.list = athletes;
  setAccount('parent');
  await startParentSession();
}

function Probe() {
  const location = useLocation();
  return <output data-testid="location" data-path={location.pathname} />;
}

/**
 * The app at `path` inside AppShell (the editor host and the "Now showing" toast live there): /family renders the real
 * FamilyPage (with the first-athlete page when there is no athlete), any other path only the probe.
 */
export function renderApp(path = '/family') {
  return render(
    <I18nextProvider i18n={i18nForTests}>
      <MemoryRouter initialEntries={[path]}>
        <AppShell>
          <Routes>
            <Route path="/family" element={<><FamilyPage /><Probe /></>} />
            <Route path="*" element={<Probe />} />
          </Routes>
        </AppShell>
      </MemoryRouter>
    </I18nextProvider>,
  );
}

/** Only the editor host, on a page with the probe. */
export function renderHost(path = '/standings') {
  return render(
    <I18nextProvider i18n={i18nForTests}>
      <MemoryRouter initialEntries={[path]}>
        <Routes><Route path="*" element={<Probe />} /></Routes>
        <AthleteEditorHost />
      </MemoryRouter>
    </I18nextProvider>,
  );
}

export const pathIs = (path: string) => waitFor(() => expect(screen.getByTestId('location')).toHaveAttribute('data-path', path));
export const store = () => useAthleteStore.getState();

type User = ReturnType<typeof userEvent.setup>;

/** Name, birth month and year, gender (and consent) inside `scope`. */
export async function fillWho(user: User, scope: HTMLElement, v = { name: 'Noah', month: '3', year: '2020', gender: 'Boy' }) {
  const s = within(scope);
  await user.type(s.getByRole('textbox', { name: 'Name' }), v.name);
  await user.selectOptions(s.getByRole('combobox', { name: 'Birth month' }), v.month);
  await user.selectOptions(s.getByRole('combobox', { name: 'Birth year' }), v.year);
  await user.click(s.getByRole('button', { name: v.gender }));
}

export async function addSport(user: User, scope: HTMLElement, name: string) {
  await user.click(await within(scope).findByRole('button', { name: 'Add a sport' }));
  await user.click(within(within(scope).getByRole('list', { name: 'Sports to add' })).getByRole('button', { name: new RegExp(`^${name}`) }));
}

export const preview = () => screen.getByTestId('athlete-card-preview');
/** The preview card itself (one image with a summary). */
export const previewCard = () => preview().querySelector('article') as HTMLElement;
/** "S:earned M:notStarted …" from the drawn patches. */
export function patchStates(scope: HTMLElement): string {
  return Array.from(scope.querySelectorAll('.vh-patches .vh-lp')).map((el) => {
    const state = ['earned', 'part', 'todo', 'req'].find((s) => el.classList.contains(`vh-lp--${s}`));
    return `${el.textContent}:${state}`;
  }).join(' ');
}

export { act };
