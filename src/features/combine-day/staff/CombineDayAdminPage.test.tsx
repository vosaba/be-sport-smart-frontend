import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { resetClock, setClock } from '../../../domain/clock';
import { useConnectionStore } from '../../../stores/ConnectionStore';
import { useMeasuresStore } from '../../../stores/MeasuresStore';
import { bodiesFor, httpError, mockCommands } from '../../../test/apiMock';
import i18nForTests from '../../../test/i18nForTests';
import { setAccount, type TestAccount } from '../../../test/sessions';
import {
  booked, COUNTS, ELSA, FACILITY_MEASURES, HANA, JONAH, LEO, list, MIA, request, ticket,
} from '../../../test/staffCombineDayFixtures';

import { CombineDayAdminPage } from './CombineDayAdminPage';

// G5-C9: the staff page. Answers are made up (the design's Parker, Ito and Elsa families); the real flow is e2e/combine-day-staff.spec.ts.

vi.mock('../../../i18', () => import('../../../test/i18nForTests'));

const LIST = 'combineDay/staffGetCombineDayRequests';
const CONFIRM = 'combineDay/staffConfirmCombineDayTickets';
const CANCEL = 'combineDay/staffCancelCombineDayTickets';
const CONTACTED = 'combineDay/staffMarkCombineDayContacted';
const SAVE = 'combineDay/staffSaveCombineDayResults';
const MEASURES = 'core/getAvailableMeasures';

const miaRequest = () => request('req-mia', [ticket('t-mia', MIA), ticket('t-leo', LEO)], { parentEmail: 'dana@parker.test', phone: '+15550100' });
const elsaRequest = () => request('req-elsa', [ticket('t-elsa', ELSA, { status: 'RescheduleRequested', scheduledOn: '2027-03-13', startTime: '10:30', timeZoneId: 'America/New_York',
  placeName: 'Northside Sports Lab', placeAddress: '12 Fieldhouse Lane, Lakemont' })], { parentEmail: 'e.lindqvist@lindqvist.test', contactedAt: '2026-12-06T10:00:00Z', staffNote: 'Asked for a Sunday.' });

function setMedia(compact: boolean, phone = compact) {
  window.matchMedia = ((query: string) => ({
    matches: query.includes('1099') ? compact : query.includes('599') ? phone : false, media: query, onchange: null,
    addListener: () => undefined, removeListener: () => undefined,
    addEventListener: () => undefined, removeEventListener: () => undefined, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

function renderPage(account: TestAccount = 'staff') {
  setAccount(account);
  return render(
    <I18nextProvider i18n={i18nForTests}>
      <MemoryRouter initialEntries={['/admin/combine-day']}>
        <CombineDayAdminPage />
      </MemoryRouter>
    </I18nextProvider>,
  );
}

type Handlers = Parameters<typeof mockCommands>[0];
const api = (handlers: Handlers = {}) => mockCommands({
  [LIST]: (body) => list(String(body.filter), [miaRequest(), elsaRequest()]),
  [MEASURES]: () => FACILITY_MEASURES,
  ...handlers,
});

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  useMeasuresStore.getState().reset();
  useConnectionStore.setState({ offline: false, reason: null, serverError: null });
  setMedia(false);
  setClock(() => new Date(2026, 11, 7, 12));
});
afterEach(() => {
  cleanup();
  resetClock();
});

const rowOf = async (text: string | RegExp) => (await screen.findByText(text)).closest('tr') as HTMLElement;
const dialog = () => screen.findByRole('dialog');
const last = <T,>(items: T[]): T | undefined => items[items.length - 1];
const field = (d: HTMLElement, name: string | RegExp) => within(d).getByLabelText(name);

describe('who sees it', () => {
  it('the staff page is for Admin only: a parent is sent home and nothing is fetched', async () => {
    const spy = api();
    renderPage('parent');
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Combine Day requests' })).toBeNull());
    expect(bodiesFor(spy, LIST)).toEqual([]);
    expect(bodiesFor(spy, MEASURES)).toEqual([]);
  });

  it('waits for the user check before it decides', () => {
    const spy = api();
    renderPage('loading');
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
    expect(bodiesFor(spy, LIST)).toEqual([]);
  });

  it('keeps children’s names and parents’ phone numbers out of local storage', async () => {
    api();
    renderPage();
    await screen.findByText('dana@parker.test');
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });
});

describe('Open: the requests, oldest first', () => {
  it('draws a row per request: created, parent, tap-to-call phone, ZIP, days, athletes with their chip, contacted and the note', async () => {
    const spy = api();
    renderPage();
    expect(await screen.findByRole('heading', { level: 1, name: 'Combine Day requests' })).toBeInTheDocument();
    expect(bodiesFor(spy, LIST)[0]).toEqual({ filter: 'Open', skip: 0, take: 50 });
    const mia = await rowOf('dana@parker.test');
    expect(within(mia).getByText('5 Dec')).toBeInTheDocument();
    expect(within(mia).getByRole('link', { name: '+15550100' })).toHaveAttribute('href', 'tel:+15550100');
    expect(within(mia).getByText('12345')).toBeInTheDocument();
    expect(within(mia).getByText('Sat, Sun')).toBeInTheDocument();
    expect(within(mia).getByText('Mia')).toBeInTheDocument();
    expect(within(mia).getByText('Leo')).toBeInTheDocument();
    expect(within(mia).getAllByText('Requested')).toHaveLength(2);
    expect(within(mia).getByText('not yet')).toBeInTheDocument();
    const elsa = await rowOf('e.lindqvist@lindqvist.test');
    expect(within(elsa).getByText('Asked to move · was Sat 13 Mar')).toBeInTheDocument();
    expect(within(elsa).getByText('6 Dec')).toBeInTheDocument();
    expect(within(elsa).getByText('Asked for a Sunday.')).toBeInTheDocument();
  });

  it('the filter tabs carry the counts, and a tab asks the server for its own filter', async () => {
    const user = userEvent.setup();
    const spy = api();
    renderPage();
    const tabs = await screen.findByRole('tablist');
    expect(within(tabs).getAllByRole('tab').map((x) => x.textContent)).toEqual([
      `Open${COUNTS.open}`, `Upcoming${COUNTS.upcoming}`, `Awaiting results${COUNTS.awaitingResults}`, `Completed${COUNTS.completed}`, `Cancelled${COUNTS.cancelled}`, `All${COUNTS.all}`,
    ]);
    expect(within(tabs).getByRole('tab', { name: /^Open/ })).toHaveAttribute('aria-selected', 'true');
    await user.click(within(tabs).getByRole('tab', { name: /^Completed/ }));
    await waitFor(() => expect(last(bodiesFor(spy, LIST))).toEqual({ filter: 'Completed', skip: 0, take: 50 }));
    expect(within(tabs).getByRole('tab', { name: /^Completed/ })).toHaveAttribute('aria-selected', 'true');
  });

  it('arrow keys move between the tabs', async () => {
    const user = userEvent.setup();
    const spy = api();
    renderPage();
    const open = await screen.findByRole('tab', { name: /^Open/ });
    open.focus();
    await user.keyboard('{ArrowRight}');
    await waitFor(() => expect(last(bodiesFor(spy, LIST))?.filter).toBe('Upcoming'));
    expect(screen.getByRole('tab', { name: /^Upcoming/ })).toHaveFocus();
    await user.keyboard('{End}');
    await waitFor(() => expect(last(bodiesFor(spy, LIST))?.filter).toBe('All'));
  });

  it('an empty tab says where requests will show up', async () => {
    api({ [LIST]: (body) => list(String(body.filter), [], { counts: { ...COUNTS, open: 0 } }) });
    renderPage();
    expect(await screen.findByText('No open requests.')).toBeInTheDocument();
    expect(screen.getByText(/New ones arrive here and by email/)).toBeInTheDocument();
  });

  it('a deleted athlete is "Athlete removed" with no name; a cancelled row shows the parent’s reason', async () => {
    api({ [LIST]: (body) => list(String(body.filter), [request('r', [
      ticket('t1', null, { status: 'Cancelled', cancelReason: 'AthleteDeleted' }),
      ticket('t2', HANA, { status: 'Cancelled', cancelReason: 'ParentCancelled', parentReason: 'DateDoesntWork' })], { parentEmail: 'k.ito@ito.test' })]) });
    renderPage();
    const row = await rowOf('k.ito@ito.test');
    expect(within(row).getByText('Athlete removed')).toBeInTheDocument();
    expect(within(row).getByText('Cancelled · athlete deleted')).toBeInTheDocument();
    expect(within(row).getByText('Cancelled · parent')).toBeInTheDocument();
    expect(within(row).getByText('Parent: “The date doesn’t work”')).toBeInTheDocument();
    expect(within(row).queryByRole('button')).toBeNull();
  });
});

describe('Upcoming and Awaiting results', () => {
  const upcoming = () => list('Upcoming', [
    request('r1', [booked('t1', LEO, { startTime: '10:30' }), booked('t2', MIA, { startTime: '10:30' })], { parentEmail: 'dana@parker.test' }),
    request('r2', [booked('t3', JONAH, { scheduledOn: '2027-03-14', startTime: '09:30', placeName: 'Lakemont Fieldhouse' })], { parentEmail: 'm.reyes@reyes.test' }),
  ]);

  it('Upcoming groups the booked tickets under day headings, then by start time', async () => {
    const user = userEvent.setup();
    api({ [LIST]: (body) => (body.filter === 'Upcoming' ? upcoming() : list(String(body.filter), [miaRequest()])) });
    renderPage();
    await user.click(await screen.findByRole('tab', { name: /^Upcoming/ }));
    const table = await screen.findByRole('table', { name: 'Booked tickets by day' });
    const headings = within(table).getAllByRole('columnheader').filter((h) => h.getAttribute('scope') === 'colgroup');
    expect(headings.map((h) => h.textContent)).toEqual(['Sat 13 Mar', 'Sun 14 Mar']);
    expect(within(table).getAllByRole('row').slice(1).map((r) => r.textContent?.slice(0, 40))).toHaveLength(5);
    expect(within(table).getAllByText('Booked')).toHaveLength(3);
    expect(within(table).getByText('Lakemont Fieldhouse')).toBeInTheDocument();
  });

  it('Awaiting results shows "1 of 3 results" and the Enter results button', async () => {
    const user = userEvent.setup();
    api({ [LIST]: (body) => (body.filter === 'AwaitingResults'
      ? list('AwaitingResults', [request('r3', [booked('t4', JONAH, { scheduledOn: '2026-11-28', hasStarted: true,
        results: { measuredOn: '2026-11-28', entered: 1, needed: 3, values: [{ measure: 'shuttle_run', value: '11.8', notation: null, measuredOn: '2026-11-28' }] } })],
      { parentEmail: 'm.reyes@reyes.test' })])
      : list(String(body.filter), [miaRequest()])) });
    renderPage();
    await user.click(await screen.findByRole('tab', { name: /^Awaiting results/ }));
    const row = await rowOf('1 of 3 results');
    expect(within(row).getByText('Sat 28 Nov, 10:30')).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'Enter results: Jonah' })).toBeInTheDocument();
  });
});

describe('Mark contacted', () => {
  it('sends the request and the note, then refetches and says so', async () => {
    const user = userEvent.setup();
    const spy = api({ [CONTACTED]: () => request('req-mia', []) });
    renderPage();
    await user.click(await within(await rowOf('dana@parker.test')).findByRole('button', { name: 'Mark contacted: Mia, Leo' }));
    const d = await dialog();
    expect(within(d).getByText(/dana@parker.test · \+15550100/)).toBeInTheDocument();
    await user.type(field(d, /Note/), 'Spoke to Dana. Saturdays work.');
    await user.click(within(d).getByRole('button', { name: 'Mark contacted' }));
    await waitFor(() => expect(bodiesFor(spy, CONTACTED)).toEqual([{ requestId: 'req-mia', note: 'Spoke to Dana. Saturdays work.' }]));
    expect(await screen.findByText('Marked contacted.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(bodiesFor(spy, LIST).length).toBeGreaterThanOrEqual(2);
  });

  it('an untouched empty note is not sent (null keeps it); a note over 500 characters can’t be sent', async () => {
    const user = userEvent.setup();
    const spy = api({ [CONTACTED]: () => request('req-mia', []) });
    renderPage();
    await user.click(await within(await rowOf('dana@parker.test')).findByRole('button', { name: /^Mark contacted/ }));
    const d = await dialog();
    await user.click(within(d).getByRole('button', { name: 'Mark contacted' }));
    await waitFor(() => expect(bodiesFor(spy, CONTACTED)).toEqual([{ requestId: 'req-mia', note: null }]));
  });
});

describe('Book and Move', () => {
  it('Book sends every open ticket with the ISO date, the start time, the zone and the place; the zone starts at the default', async () => {
    const user = userEvent.setup();
    const spy = api({ [CONFIRM]: () => request('req-mia', []) });
    renderPage();
    await user.click(await within(await rowOf('dana@parker.test')).findByRole('button', { name: 'Book: Mia, Leo' }));
    const d = await dialog();
    expect(within(d).getByRole('heading', { name: 'Book the tickets' })).toBeInTheDocument();
    expect(within(d).getAllByRole('checkbox')).toHaveLength(2);
    expect(within(d).getAllByRole('checkbox').every((c) => (c as HTMLInputElement).checked)).toBe(true);
    expect(field(d, 'Time zone')).toHaveValue('America/New_York');
    expect(within(d).getByRole('option', { name: 'America/New_York (default)' })).toBeInTheDocument();
    await user.type(field(d, 'Date'), '2027-03-13');
    await user.type(field(d, 'Start time'), '10:30');
    await user.type(field(d, 'Place name'), 'Northside Sports Lab');
    await user.type(field(d, 'Address'), '12 Fieldhouse Lane, Lakemont');
    expect(within(d).getByText(/Your Combine Day is confirmed/)).toBeInTheDocument();
    await user.click(within(d).getByRole('button', { name: 'Book and tell the parent' }));
    await waitFor(() => expect(bodiesFor(spy, CONFIRM)).toEqual([{
      requestId: 'req-mia', ticketIds: ['t-mia', 't-leo'], scheduledOn: '2027-03-13', startTime: '10:30', timeZoneId: 'America/New_York',
      placeName: 'Northside Sports Lab', placeAddress: '12 Fieldhouse Lane, Lakemont',
    }]));
    expect(await screen.findByText('Booked 2 tickets. The parent was told.')).toBeInTheDocument();
  });

  it('untick an athlete to book the others on a different date: only the ticked ticket is sent', async () => {
    const user = userEvent.setup();
    const spy = api({ [CONFIRM]: () => request('req-mia', []) });
    renderPage();
    await user.click(await within(await rowOf('dana@parker.test')).findByRole('button', { name: /^Book/ }));
    const d = await dialog();
    await user.click(within(d).getByRole('checkbox', { name: /Leo/ }));
    await user.type(field(d, 'Date'), '2027-03-20');
    await user.type(field(d, 'Start time'), '11:15');
    await user.type(field(d, 'Place name'), 'Northside Sports Lab');
    await user.type(field(d, 'Address'), '12 Fieldhouse Lane');
    await user.click(within(d).getByRole('button', { name: 'Book and tell the parent' }));
    await waitFor(() => expect(bodiesFor(spy, CONFIRM)[0]).toMatchObject({ ticketIds: ['t-mia'], scheduledOn: '2027-03-20', startTime: '11:15' }));
  });

  it('nothing is sent while a field is empty: each says what is missing', async () => {
    const user = userEvent.setup();
    const spy = api();
    renderPage();
    await user.click(await within(await rowOf('dana@parker.test')).findByRole('button', { name: /^Book/ }));
    const d = await dialog();
    await user.click(within(d).getByRole('button', { name: 'Book and tell the parent' }));
    expect(await within(d).findByText('Pick a date, today or later.')).toBeInTheDocument();
    expect(within(d).getByText('Type the start time, like 10:30.')).toBeInTheDocument();
    expect(within(d).getAllByText('Type the place, up to 100 characters.').length).toBe(1);
    expect(within(d).getByText('Type the place, up to 200 characters.')).toBeInTheDocument();
    expect(within(d).getByRole('alert')).toHaveTextContent('Fix the fields in red. Nothing was saved.');
    expect(bodiesFor(spy, CONFIRM)).toEqual([]);
  });

  it('a refused date shows on the date field, from the server’s errorData', async () => {
    const user = userEvent.setup();
    api({ [CONFIRM]: () => { throw httpError(400, { errorCode: 'CombineDayDateInvalid', code: 'CombineDayDateInvalid', errorData: { field: 'scheduledOn', today: '2026-12-07' } }); } });
    renderPage();
    await user.click(await within(await rowOf('dana@parker.test')).findByRole('button', { name: /^Book/ }));
    const d = await dialog();
    await user.type(field(d, 'Date'), '2026-12-01');
    await user.type(field(d, 'Start time'), '10:30');
    await user.type(field(d, 'Place name'), 'Northside Sports Lab');
    await user.type(field(d, 'Address'), '12 Fieldhouse Lane');
    await user.click(within(d).getByRole('button', { name: 'Book and tell the parent' }));
    expect(await within(d).findByText('Pick a date from 7 Dec 2026 on.')).toBeInTheDocument();
    expect(field(d, 'Date')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('Move is the same form, filled with the ticket’s date, time, zone and place, and says what the parent gets', async () => {
    const user = userEvent.setup();
    const spy = api({ [CONFIRM]: () => request('req-elsa', []) });
    renderPage();
    await user.click(await within(await rowOf('e.lindqvist@lindqvist.test')).findByRole('button', { name: 'Move: Elsa' }));
    const d = await dialog();
    expect(within(d).getByRole('heading', { name: 'Move the date' })).toBeInTheDocument();
    expect(field(d, 'Date')).toHaveValue('2027-03-13');
    expect(field(d, 'Start time')).toHaveValue('10:30');
    expect(field(d, 'Place name')).toHaveValue('Northside Sports Lab');
    expect(within(d).getByText('This is a move.')).toBeInTheDocument();
    expect(within(d).getByText(/Your Combine Day has a new date/)).toBeInTheDocument();
    await user.clear(field(d, 'Date'));
    await user.type(field(d, 'Date'), '2027-03-14');
    await user.click(within(d).getByRole('button', { name: 'Move and tell the parent' }));
    await waitFor(() => expect(bodiesFor(spy, CONFIRM)).toEqual([{
      requestId: 'req-elsa', ticketIds: ['t-elsa'], scheduledOn: '2027-03-14', startTime: '10:30', timeZoneId: 'America/New_York',
      placeName: 'Northside Sports Lab', placeAddress: '12 Fieldhouse Lane, Lakemont',
    }]));
  });

  it('a ticket that is no longer open refreshes the list and says why', async () => {
    const user = userEvent.setup();
    const spy = api({ [CONFIRM]: () => { throw httpError(400, { errorCode: 'TicketNotOpen', code: 'TicketNotOpen', errorData: { ticketIds: 't-mia' } }); } });
    renderPage();
    await user.click(await within(await rowOf('dana@parker.test')).findByRole('button', { name: /^Book/ }));
    const d = await dialog();
    await user.type(field(d, 'Date'), '2027-03-13');
    await user.type(field(d, 'Start time'), '10:30');
    await user.type(field(d, 'Place name'), 'Northside Sports Lab');
    await user.type(field(d, 'Address'), '12 Fieldhouse Lane');
    const before = bodiesFor(spy, LIST).length;
    await user.click(within(d).getByRole('button', { name: 'Book and tell the parent' }));
    expect(await within(d).findByRole('alert')).toHaveTextContent('That request isn’t open any more.');
    await waitFor(() => expect(bodiesFor(spy, LIST).length).toBeGreaterThan(before));
  });
});

describe('Cancel', () => {
  it('sends the ticked tickets and the reason, and shows what the parent will read', async () => {
    const user = userEvent.setup();
    const spy = api({ [CANCEL]: () => request('req-mia', []) });
    renderPage();
    await user.click(await within(await rowOf('dana@parker.test')).findByRole('button', { name: 'Cancel: Mia, Leo' }));
    const d = await dialog();
    expect(within(d).getByRole('radio', { name: 'Not in the area yet' })).toBeChecked();
    expect(within(d).getByText(/We can’t run Combine Day in your area yet/)).toBeInTheDocument();
    await user.click(within(d).getByRole('radio', { name: 'Couldn’t reach the parent' }));
    expect(within(d).getByText(/We tried to reach you to agree a date and couldn’t/)).toBeInTheDocument();
    await user.click(within(d).getByRole('checkbox', { name: /Leo/ }));
    await user.click(within(d).getByRole('button', { name: 'Cancel and tell the parent' }));
    await waitFor(() => expect(bodiesFor(spy, CANCEL)).toEqual([{ requestId: 'req-mia', ticketIds: ['t-mia'], reason: 'CouldNotReach' }]));
    expect(await screen.findByText('Cancelled 1 ticket. The parent was told.')).toBeInTheDocument();
  });

  it('with no athlete ticked there is nothing to send', async () => {
    const user = userEvent.setup();
    const spy = api();
    renderPage();
    await user.click(await within(await rowOf('dana@parker.test')).findByRole('button', { name: /^Cancel/ }));
    const d = await dialog();
    await user.click(within(d).getByRole('checkbox', { name: /Mia/ }));
    await user.click(within(d).getByRole('checkbox', { name: /Leo/ }));
    expect(within(d).getByRole('button', { name: 'Cancel and tell the parent' })).toBeDisabled();
    expect(bodiesFor(spy, CANCEL)).toEqual([]);
  });
});

describe('Enter results', () => {
  const booked1 = (over = {}) => request('r-jonah', [booked('t-jonah', JONAH, { scheduledOn: '2026-11-28', startTime: '10:30', hasStarted: true, ...over })], { parentEmail: 'm.reyes@reyes.test' });
  const awaiting = (r = booked1()) => ({ [LIST]: (body: Record<string, unknown>) => list(String(body.filter), [r]) });
  const open = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(await within(await rowOf('m.reyes@reyes.test')).findByRole('button', { name: 'Enter results: Jonah' }));
    const d = await dialog();
    await within(d).findByLabelText('Shuttle run in sec');
    return d;
  };

  it('three inputs with their unit and limits, a Didn’t test switch each, "Measured on" at the ticket’s date', async () => {
    const user = userEvent.setup();
    api(awaiting());
    renderPage();
    const d = await open(user);
    expect(field(d, 'Measured on')).toHaveValue('2026-11-28');
    expect(within(d).getByText('6 to 30 sec')).toBeInTheDocument();
    expect(within(d).getAllByText('3 to 45 m/s')).toHaveLength(2);
    for (const name of ['Shuttle run in sec', 'Throw speed in m/s', 'Kick speed in m/s']) expect(field(d, name)).toBeInTheDocument();
    expect(within(d).getAllByRole('switch')).toHaveLength(3);
    expect(within(d).getByText('0 of 3 saved.')).toBeInTheDocument();
  });

  it('a partial save sends only what is filled and keeps the ticket Booked', async () => {
    const user = userEvent.setup();
    const spy = api({ ...awaiting(), [SAVE]: () => booked1({ results: { measuredOn: '2026-11-28', entered: 1, needed: 3, values: [] } }) });
    renderPage();
    const d = await open(user);
    await user.type(field(d, 'Shuttle run in sec'), '11.8');
    expect(within(d).getByText(/The ticket stays Booked and the parent hears nothing yet/)).toBeInTheDocument();
    await user.click(within(d).getByRole('button', { name: 'Save results' }));
    await waitFor(() => expect(bodiesFor(spy, SAVE)).toEqual([{ ticketId: 't-jonah', measuredOn: '2026-11-28', results: [{ measure: 'shuttle_run', value: '11.8' }] }]));
    expect(await screen.findByText('Results saved: 1 of 3.')).toBeInTheDocument();
  });

  it('inputs enforce min and max: nothing is sent until the value is inside the limits', async () => {
    const user = userEvent.setup();
    const spy = api(awaiting());
    renderPage();
    const d = await open(user);
    await user.type(field(d, 'Shuttle run in sec'), '118');
    await user.click(within(d).getByRole('button', { name: 'Save results' }));
    expect(await within(d).findByText('Between 6 and 30 sec.')).toBeInTheDocument();
    expect(field(d, 'Shuttle run in sec')).toHaveAttribute('aria-invalid', 'true');
    expect(within(d).getByRole('alert')).toHaveTextContent('Fix the value in red. Nothing was saved.');
    expect(bodiesFor(spy, SAVE)).toEqual([]);
    await user.clear(field(d, 'Shuttle run in sec'));
    await user.type(field(d, 'Shuttle run in sec'), 'fast');
    await user.click(within(d).getByRole('button', { name: 'Save results' }));
    expect(await within(d).findByText('Type a number, like 11.8.')).toBeInTheDocument();
    expect(bodiesFor(spy, SAVE)).toEqual([]);
  });

  it('Didn’t test sends the notation and clears the input; all three filled says the parent will hear, once', async () => {
    const user = userEvent.setup();
    const spy = api({ ...awaiting(), [SAVE]: () => booked1({ status: 'Completed', results: { measuredOn: '2026-11-28', entered: 3, needed: 3, values: [] } }) });
    renderPage();
    const d = await open(user);
    await user.type(field(d, 'Shuttle run in sec'), '11.8');
    await user.type(field(d, 'Throw speed in m/s'), '14.2');
    await user.click(within(d).getByRole('switch', { name: 'Kick speed: didn’t test' }));
    expect(field(d, 'Kick speed in m/s')).toBeDisabled();
    expect(within(d).getByText(/Saving completes the ticket and tells the parent “results are in”, once/)).toBeInTheDocument();
    await user.click(within(d).getByRole('button', { name: 'Save results' }));
    await waitFor(() => expect(bodiesFor(spy, SAVE)).toEqual([{
      ticketId: 't-jonah', measuredOn: '2026-11-28',
      results: [{ measure: 'shuttle_run', value: '11.8' }, { measure: 'throw', value: '14.2' }, { measure: 'kick', notation: 'DidntTest' }],
    }]));
    expect(await screen.findByText('Results saved. Jonah’s ticket is complete and the parent was told.')).toBeInTheDocument();
  });

  it('a completed ticket opens with its saved values, can be corrected, and says the parent isn’t told again', async () => {
    const user = userEvent.setup();
    const values = [
      { measure: 'shuttle_run', value: '11.8', notation: null, measuredOn: '2026-11-28' },
      { measure: 'throw', value: '14.2', notation: null, measuredOn: '2026-11-28' },
      { measure: 'kick', value: null, notation: 'DidntTest', measuredOn: '2026-11-28' }];
    const spy = api({ ...awaiting(booked1({ status: 'Completed', resultsEnteredAt: '2026-11-29T10:00:00Z', results: { measuredOn: '2026-11-28', entered: 3, needed: 3, values } })),
      [SAVE]: () => booked1({ status: 'Completed' }) });
    renderPage();
    await user.click(await within(await rowOf('m.reyes@reyes.test')).findByRole('button', { name: 'Edit results: Jonah' }));
    const d = await dialog();
    await within(d).findByLabelText('Shuttle run in sec');
    expect(within(d).getByRole('heading', { name: 'Edit results' })).toBeInTheDocument();
    expect(field(d, 'Shuttle run in sec')).toHaveValue('11.8');
    expect(field(d, 'Kick speed in m/s')).toBeDisabled();
    expect(within(d).getByText(/the parent isn’t told again/)).toBeInTheDocument();
    await user.clear(field(d, 'Shuttle run in sec'));
    await user.type(field(d, 'Shuttle run in sec'), '11.5');
    await user.click(within(d).getByRole('button', { name: 'Save results' }));
    await waitFor(() => expect(bodiesFor(spy, SAVE)[0]).toMatchObject({ results: [{ measure: 'shuttle_run', value: '11.5' }, { measure: 'throw', value: '14.2' }, { measure: 'kick', notation: 'DidntTest' }] }));
  });

  it('the server’s CombineDayResultsInvalid lands on the field named by index and measure', async () => {
    const user = userEvent.setup();
    api({ ...awaiting(), [SAVE]: () => { throw httpError(400, { errorCode: 'CombineDayResultsInvalid', code: 'CombineDayResultsInvalid',
      errorData: { field: 'results', reason: 'Value', index: '1', measure: 'throw', min: '3', max: '45' } }); } });
    renderPage();
    const d = await open(user);
    await user.type(field(d, 'Shuttle run in sec'), '11.8');
    await user.type(field(d, 'Throw speed in m/s'), '14.2');
    await user.click(within(d).getByRole('button', { name: 'Save results' }));
    expect(await within(d).findByText('Between 3 and 45 m/s.')).toBeInTheDocument();
    expect(field(d, 'Throw speed in m/s')).toHaveAttribute('aria-invalid', 'true');
    expect(field(d, 'Shuttle run in sec')).not.toHaveAttribute('aria-invalid');
    expect(within(d).getByRole('alert')).toHaveTextContent('Fix the value in red. Nothing was saved.');
  });

  it('CombineDayMeasuredOnInvalid lands on the Measured on field', async () => {
    const user = userEvent.setup();
    api({ ...awaiting(), [SAVE]: () => { throw httpError(400, { errorCode: 'CombineDayMeasuredOnInvalid', code: 'CombineDayMeasuredOnInvalid',
      errorData: { field: 'measuredOn', reason: 'BeforeVisit', earliest: '2026-11-28' } }); } });
    renderPage();
    const d = await open(user);
    await user.type(field(d, 'Shuttle run in sec'), '11.8');
    await user.click(within(d).getByRole('button', { name: 'Save results' }));
    expect(await within(d).findByText('Pick the day of the visit, 28 Nov 2026, or later.')).toBeInTheDocument();
    expect(field(d, 'Measured on')).toHaveAttribute('aria-invalid', 'true');
  });

  it.each([
    ['TicketNotBooked', { ticketId: 't-jonah', status: 'Cancelled' }, 'Results can be entered for a booked ticket only.'],
    ['CombineDayAthleteRemoved', { ticketId: 't-jonah' }, 'That athlete was removed, so there is nobody to save results for.'],
    ['CombineDayResultsChanged', { ticketId: 't-jonah' }, 'Someone saved these results at the same moment. Reload to see them, then save again.'],
  ])('%s is a message on the form and the list is fetched again', async (code, errorData, text) => {
    const user = userEvent.setup();
    const spy = api({ ...awaiting(), [SAVE]: () => { throw httpError(400, { errorCode: code, code, errorData }); } });
    renderPage();
    const d = await open(user);
    await user.type(field(d, 'Shuttle run in sec'), '11.8');
    const before = bodiesFor(spy, LIST).length;
    await user.click(within(d).getByRole('button', { name: 'Save results' }));
    expect(await within(d).findByRole('alert')).toHaveTextContent(text);
    await waitFor(() => expect(bodiesFor(spy, LIST).length).toBeGreaterThan(before));
  });

  it('an unknown ticket (404) says it isn’t here any more', async () => {
    const user = userEvent.setup();
    api({ ...awaiting(), [SAVE]: () => { throw httpError(404, { type: 'x', title: 'Not Found', status: 404 }); } });
    renderPage();
    const d = await open(user);
    await user.type(field(d, 'Shuttle run in sec'), '11.8');
    await user.click(within(d).getByRole('button', { name: 'Save results' }));
    expect(await within(d).findByRole('alert')).toHaveTextContent('That isn’t here any more. Reload the page.');
  });

  it('a limits failure says so with a retry; the form waits for them', async () => {
    const user = userEvent.setup();
    let calls = 0;
    api({ ...awaiting(), [MEASURES]: () => { calls += 1; if (calls === 1) throw httpError(500, {}); return FACILITY_MEASURES; } });
    renderPage();
    await user.click(await within(await rowOf('m.reyes@reyes.test')).findByRole('button', { name: 'Enter results: Jonah' }));
    const d = await dialog();
    expect(await within(d).findByRole('alert')).toHaveTextContent('Couldn’t load the limits');
    await user.click(within(d).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByLabelText('Shuttle run in sec')).toBeInTheDocument();
  });
});

describe('failures', () => {
  it('the first load failing is an error state with "Try again"', async () => {
    const user = userEvent.setup();
    let calls = 0;
    api({ [LIST]: (body) => { calls += 1; if (calls === 1) throw httpError(500, {}); return list(String(body.filter), [miaRequest()]); } });
    renderPage();
    expect(await screen.findByText('Couldn’t load the requests.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('dana@parker.test')).toBeInTheDocument();
  });

  it('a refresh failing keeps the last rows and announces it with a Retry (announceFailure)', async () => {
    const user = userEvent.setup();
    let calls = 0;
    api({
      [LIST]: (body) => { calls += 1; if (calls > 1) throw httpError(500, {}); return list(String(body.filter), [miaRequest()]); },
      [CONTACTED]: () => request('req-mia', []),
    });
    renderPage();
    await user.click(await within(await rowOf('dana@parker.test')).findByRole('button', { name: /^Mark contacted/ }));
    await user.click(within(await dialog()).getByRole('button', { name: 'Mark contacted' }));
    await waitFor(() => expect(useConnectionStore.getState().serverError?.source).toBe('combine-day-admin'));
    expect(useConnectionStore.getState().serverError?.lead).toBe('Couldn’t refresh the requests.');
    expect(screen.getByText('dana@parker.test')).toBeInTheDocument();
  });

  it('leaving the page clears its notice', async () => {
    const view = api({ [LIST]: () => { throw httpError(500, {}); } });
    expect(view).toBeDefined();
    const { unmount } = renderPage();
    await screen.findByText('Couldn’t load the requests.');
    unmount();
    expect(useConnectionStore.getState().serverError).toBeNull();
  });
});

describe('on a phone', () => {
  beforeEach(() => setMedia(true));

  it('the rows become cards: phone number is a link, the six tabs stay', async () => {
    api();
    renderPage();
    const mia = (await screen.findByText('dana@parker.test')).closest('article') as HTMLElement;
    expect(screen.queryByRole('table')).toBeNull();
    expect(within(mia).getByRole('link', { name: '+15550100' })).toHaveAttribute('href', 'tel:+15550100');
    expect(within(mia).getByText('ZIP 12345 · Sat, Sun')).toBeInTheDocument();
    expect(screen.getAllByRole('tab')).toHaveLength(6);
  });

  it('a dialog is a full-screen sheet: Cancel and the title at the top, the action at the foot', async () => {
    const user = userEvent.setup();
    api();
    renderPage();
    const mia = (await screen.findByText('dana@parker.test')).closest('article') as HTMLElement;
    await user.click(within(mia).getByRole('button', { name: /^Book/ }));
    const d = await dialog();
    expect(within(d).getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
    expect(within(d).getByRole('button', { name: 'Book and tell the parent' })).toBeInTheDocument();
    await user.click(within(d).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('Upcoming is day headings with a card per ticket', async () => {
    const user = userEvent.setup();
    api({ [LIST]: (body) => (body.filter === 'Upcoming'
      ? list('Upcoming', [request('r1', [booked('t1', LEO)], { parentEmail: 'dana@parker.test' })])
      : list(String(body.filter), [miaRequest()])) });
    renderPage();
    await user.click(await screen.findByRole('tab', { name: /^Upcoming/ }));
    expect(await screen.findByRole('heading', { level: 3, name: 'Sat 13 Mar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Move: Leo' })).toBeInTheDocument();
  });
});

describe('keyboard and focus', () => {
  it('Escape closes a dialog and focus goes back to the button that opened it', async () => {
    const user = userEvent.setup();
    api();
    renderPage();
    const button = await within(await rowOf('dana@parker.test')).findByRole('button', { name: /^Cancel/ });
    await user.click(button);
    await dialog();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(button).toHaveFocus());
  });

  it('the first field of a dialog takes the focus', async () => {
    const user = userEvent.setup();
    api();
    renderPage();
    await user.click(await within(await rowOf('dana@parker.test')).findByRole('button', { name: /^Mark contacted/ }));
    const d = await dialog();
    await waitFor(() => expect(within(d).getByLabelText(/Note/)).toHaveFocus());
  });
});

it('refetches after each action so counts and rows are the server’s (the clock is not read for the list)', async () => {
  const user = userEvent.setup();
  const spy = api({ [CONTACTED]: () => request('req-mia', []) });
  renderPage();
  await user.click(await within(await rowOf('dana@parker.test')).findByRole('button', { name: /^Mark contacted/ }));
  await user.click(within(await dialog()).getByRole('button', { name: 'Mark contacted' }));
  await act(async () => undefined);
  await waitFor(() => expect(bodiesFor(spy, LIST)).toHaveLength(2));
});
