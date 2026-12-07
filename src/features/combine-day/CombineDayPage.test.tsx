import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { CombineDayRequestDto } from '../../api/types';
import MainRoutes from '../../components/MainRoutes';
import { resetClock, setClock } from '../../domain/clock';
import { useCombineDayStore } from '../../stores/CombineDayStore';
import { bodiesFor, type CommandHandler, httpError, mockCommands } from '../../test/apiMock';
import { athletesResponse, evaluationResponse, valuesResponse } from '../../test/athleteFixtures';
import { evaluateComputationsHandler, resetGuest } from '../../test/guestFixtures';
import i18nForTests from '../../test/i18nForTests';
import { setAccount, startParentSession, type TestAccount } from '../../test/sessions';
import { openAccountPrompt } from '../guest/accountPrompt';
import { COMBINE_DAY_KINDS, onNewNotifications } from '../notifications';

import { useCombineDayStatus } from './combineDayStatus';

type TicketDto = NonNullable<CombineDayRequestDto['tickets']>[number];

vi.mock('../../helpers/evaluationErrorHelpers', () => ({ notifyEvaluationFailed: vi.fn() }));
vi.mock('../guest/accountPrompt', async (orig) => ({ ...(await orig<object>()), openAccountPrompt: vi.fn() }));
vi.mock('../notifications', async (orig) => {
  const real = await orig<typeof import('../notifications')>();
  return { ...real, onNewNotifications: vi.fn(() => () => undefined) };
});

const dtoTicket = (over: Partial<TicketDto> = {}): TicketDto => ({
  id: 't-mia', athleteId: 'mia-id', status: 'Requested', scheduledOn: null, startTime: null, timeZoneId: null, startsAtUtc: null,
  placeName: null, placeAddress: null, resultsEnteredAt: null, results: null, cancelledAt: null, cancelReason: null, parentReason: null, ...over,
});
const dtoRequest = (tickets = [dtoTicket()], over: Partial<CombineDayRequestDto> = {}): CombineDayRequestDto => ({
  id: 'r-1', createdAt: '2026-12-04T10:00:00Z', requestedOn: '2026-12-04', status: 'Requested', zip: '12345', preferredDays: ['Sat', 'Sun'],
  phone: '+15550100', contacted: false, tickets, ...over,
});

let requests: CombineDayRequestDto[] = [];
const api = (overrides: Record<string, CommandHandler> = {}) => mockCommands({
  'athletes/getAthletes': () => athletesResponse(),
  'athletes/getAthleteValues': (b) => valuesResponse(b.athleteId as string),
  'athletes/evaluateAthlete': (b) => evaluationResponse(b.athleteId as string),
  'combineDay/getCombineDayRequests': () => ({ requests }),
  ...overrides,
});

function renderPage(account: TestAccount = 'parent', state?: unknown, path = '/combine-day') {
  setAccount(account);
  return render(
    <I18nextProvider i18n={i18nForTests}>
      <MemoryRouter initialEntries={[{ pathname: path.split('?')[0], search: path.includes('?') ? `?${path.split('?')[1]}` : '', state }]}>
        <MainRoutes />
      </MemoryRouter>
    </I18nextProvider>,
  );
}

const card = (name: string) => screen.getByRole('article', { name });
const waitCards = () => screen.findByRole('article', { name: 'Leo' });
const tick = (name: string) => fireEvent.click(screen.getByRole('checkbox', { name: new RegExp(`Add ${name} to a request`) }));

beforeEach(() => {
  localStorage.clear();
  resetGuest(undefined, true);
  useCombineDayStore.getState().reset();
  requests = [dtoRequest()];
  setClock(() => new Date(2026, 11, 7, 12));
});
afterEach(() => { cleanup(); resetClock(); vi.clearAllMocks(); });

describe('/combine-day for a parent', () => {
  it('shows a card per athlete with Mia’s existing request, and the others open to ask', async () => {
    api();
    renderPage();
    await waitCards();
    await waitFor(() => expect(card('Mia')).toHaveAttribute('data-kind', 'requested'));
    expect(card('Leo')).toHaveAttribute('data-kind', 'none');
    expect(within(card('Mia')).getByText(/Requested 4 Dec/)).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: /Add Mia/ })).toBeNull();
  });

  it('sends a request for Leo with his id, days in week order, and shows the ticket without a name in the address', async () => {
    const spy = api({
      'combineDay/createCombineDayRequest': () => {
        const made = dtoRequest([dtoTicket({ id: 't-leo', athleteId: 'leo-id' })], { id: 'r-2', createdAt: '2026-12-07T10:00:00Z', requestedOn: '2026-12-07' });
        requests = [made, ...requests];
        return made;
      },
    });
    renderPage();
    await waitCards();
    tick('Leo');
    fireEvent.click(await screen.findByRole('button', { name: 'Sun' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tue' }));
    // The newest request's ZIP and phone are in the form already.
    fireEvent.click(screen.getByRole('button', { name: /Next: confirm/ }));
    fireEvent.click(await screen.findByRole('button', { name: /Send request/ }));
    await waitFor(() => expect(bodiesFor(spy, 'combineDay/createCombineDayRequest')).toHaveLength(1));
    expect(bodiesFor(spy, 'combineDay/createCombineDayRequest')[0]).toMatchObject({ athleteIds: ['leo-id'], zip: '12345', preferredDays: ['Tue', 'Sun'], phone: '+15550100' });
    await waitFor(() => expect(card('Leo')).toHaveAttribute('data-kind', 'requested'));
    expect(JSON.stringify(spy.mock.calls.map((c) => c[0]))).not.toMatch(/Leo/);
  });

  it('does not go on without a day, and says so', async () => {
    const spy = api();
    renderPage();
    await waitCards();
    tick('Leo');
    fireEvent.click(await screen.findByRole('button', { name: /Next: confirm/ }));
    expect(await screen.findAllByText(/at least one/i)).not.toHaveLength(0);
    expect(bodiesFor(spy, 'combineDay/createCombineDayRequest')).toEqual([]);
  });

  it('refuses a second request for the same athlete kindly and refreshes the list', async () => {
    requests = [];
    const spy = api({
      'combineDay/createCombineDayRequest': () => {
        requests = [dtoRequest()];
        throw httpError(400, { errorCode: 'CombineDayAlreadyRequested', errorData: { athleteIds: ['mia-id'], requestedOn: '2026-12-04' } });
      },
    });
    renderPage();
    await waitCards();
    tick('Mia');
    fireEvent.click(await screen.findByRole('button', { name: 'Sat' }));
    fireEvent.change(screen.getByLabelText(/ZIP/i), { target: { value: '12345' } });
    fireEvent.change(screen.getByLabelText(/phone/i), { target: { value: '+15550100' } });
    fireEvent.click(screen.getByRole('button', { name: /Next: confirm/ }));
    fireEvent.click(await screen.findByRole('button', { name: /Send request/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Mia/);
    await waitFor(() => expect(card('Mia')).toHaveAttribute('data-kind', 'requested'));
    expect(bodiesFor(spy, 'combineDay/createCombineDayRequest')).toHaveLength(1);
  });

  it('preselects the athlete from router state requestFor, once', async () => {
    api();
    renderPage('parent', { requestFor: 'leo-id' });
    await waitCards();
    await waitFor(() => expect(screen.getByRole('checkbox', { name: /Leo/ })).toBeChecked());
  });

  it('a booked ticket shows the visit; Reschedule sends the ticket id; Cancel sends the ticket id', async () => {
    requests = [dtoRequest([dtoTicket({ status: 'Confirmed', scheduledOn: '2026-12-12', startTime: '10:30', startsAtUtc: '2026-12-12T15:30:00Z', timeZoneId: 'America/New_York', placeName: 'Riverside Gym' })])];
    const spy = api({
      'combineDay/askCombineDayReschedule': () => requests[0],
      'combineDay/cancelCombineDayTickets': () => requests[0],
    });
    renderPage();
    await waitCards();
    await waitFor(() => expect(card('Mia')).toHaveAttribute('data-kind', 'booked'));
    expect(within(card('Mia')).getByText(/Riverside Gym/)).toBeInTheDocument();
    expect(within(card('Mia')).getAllByText(/10:30/).length).toBeGreaterThan(0);
    fireEvent.click(within(card('Mia')).getByRole('button', { name: 'Reschedule Mia’s Combine Day' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ask to move' }));
    await waitFor(() => expect(bodiesFor(spy, 'combineDay/askCombineDayReschedule')).toHaveLength(1));
    expect(bodiesFor(spy, 'combineDay/askCombineDayReschedule')[0]).toMatchObject({ requestId: 'r-1', ticketIds: ['t-mia'] });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    fireEvent.click(within(card('Mia')).getByRole('button', { name: 'Cancel Mia’s Combine Day' }));
    const cancel = await screen.findByRole('dialog');
    fireEvent.click(within(cancel).getByRole('button', { name: 'Cancel Mia’s Combine Day' }));
    await waitFor(() => expect(bodiesFor(spy, 'combineDay/cancelCombineDayTickets')).toHaveLength(1));
    expect(bodiesFor(spy, 'combineDay/cancelCombineDayTickets')[0]).toMatchObject({ requestId: 'r-1', ticketIds: ['t-mia'] });
  });

  it('results show the coach values from the ticket', async () => {
    requests = [dtoRequest([dtoTicket({
      status: 'Completed', scheduledOn: '2026-11-20', resultsEnteredAt: '2026-11-21T10:00:00Z',
      results: { measuredOn: '2026-11-20', entered: 3, needed: 3, values: [
        { measure: 'shuttle_run', value: '11.8', notation: null, measuredOn: '2026-11-20' },
        { measure: 'throw', value: '14.2', notation: null, measuredOn: '2026-11-20' },
        { measure: 'kick', value: null, notation: 'DidntTest', measuredOn: '2026-11-20' },
      ] },
    })])];
    api();
    renderPage();
    await waitCards();
    await waitFor(() => expect(card('Mia')).toHaveAttribute('data-kind', 'results'));
    expect(within(card('Mia')).getByText('11.8')).toBeInTheDocument();
    expect(within(card('Mia')).getByText('14.2')).toBeInTheDocument();
    expect(within(card('Mia')).getByText(/didn.t test/i)).toBeInTheDocument();
  });

  it('a failed first load shows a Retry and no cards can be ticked', async () => {
    let fail = true;
    api({ 'combineDay/getCombineDayRequests': () => { if (fail) throw httpError(500, {}); return { requests }; } });
    renderPage();
    const retry = await screen.findByRole('button', { name: /Retry|Try again/i });
    expect(screen.getByRole('checkbox', { name: /Add Leo/ })).toBeDisabled();
    fail = false;
    fireEvent.click(retry);
    await waitFor(() => expect(screen.getByRole('checkbox', { name: /Add Leo/ })).toBeEnabled());
  });

  it('reloads the list when a Combine Day notification arrives', async () => {
    const spy = api();
    renderPage();
    await waitCards();
    await waitFor(() => expect(onNewNotifications).toHaveBeenCalled());
    const [listener, filter] = vi.mocked(onNewNotifications).mock.calls[vi.mocked(onNewNotifications).mock.calls.length - 1];
    expect(filter).toEqual({ kinds: COMBINE_DAY_KINDS });
    const before = bodiesFor(spy, 'combineDay/getCombineDayRequests').length;
    requests = [dtoRequest([dtoTicket({ status: 'Confirmed', scheduledOn: '2026-12-12', startTime: '10:30', startsAtUtc: '2026-12-12T15:30:00Z', placeName: 'Riverside Gym' })])];
    await act(async () => { listener([{ id: 'n1', kind: 'combineDayConfirmed', athleteId: 'mia-id' }] as never); });
    await waitFor(() => expect(bodiesFor(spy, 'combineDay/getCombineDayRequests').length).toBeGreaterThan(before));
    await waitFor(() => expect(card('Mia')).toHaveAttribute('data-kind', 'booked'));
  });

  it('the status hook (read by the Scorecard, sport detail and Family cards) follows the list', async () => {
    api();
    await startParentSession();
    const { result } = renderHook(() => ({ mia: useCombineDayStatus('mia-id'), leo: useCombineDayStatus('leo-id') }));
    await waitFor(() => expect(result.current.mia.state).toBe('requested'));
    expect(result.current.leo.state).toBe('none');
    act(() => { useCombineDayStore.setState({ requests: [] }); });
    expect(result.current.mia.state).toBe('none');
  });
});

describe('Family: Combine Day requests', () => {
  it('lists the athletes with an open request, and links to the page', async () => {
    api();
    renderPage('parent', undefined, '/family');
    const section = await screen.findByRole('region', { name: /Combine Day requests/ });
    expect(within(section).getByText('Mia')).toBeInTheDocument();
    expect(within(section).queryByText('Leo')).toBeNull();
    expect(within(section).getByText(/Requested 4 Dec/)).toBeInTheDocument();
    fireEvent.click(within(section).getByRole('button', { name: /View/ }));
    expect(await screen.findByRole('heading', { level: 1, name: /Combine Day/ })).toBeInTheDocument();
  });

  it('is not there without a request', async () => {
    requests = [];
    api();
    renderPage('parent', undefined, '/family');
    await screen.findByRole('heading', { level: 1 });
    await waitFor(() => expect(useCombineDayStore.getState().status).toBe('ready'));
    expect(screen.queryByRole('region', { name: /Combine Day requests/ })).toBeNull();
  });
});

describe('/combine-day for a guest', () => {
  it('reads the page and asks for an account on Request, with no Combine Day call', async () => {
    resetGuest({ name: 'Mia', birthYear: 2015, birthMonth: 3, gender: 'Female' });
    const spy = api({ 'core/evaluateComputations': evaluateComputationsHandler });
    renderPage('guest');
    fireEvent.click(await screen.findByRole('button', { name: /Request Combine Day/i }));
    expect(openAccountPrompt).toHaveBeenCalledWith('combine-day');
    expect(spy.mock.calls.filter(([u]) => String(u).startsWith('combineDay/'))).toEqual([]);
  });
});
