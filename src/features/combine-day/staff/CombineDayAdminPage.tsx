import Button from '@mui/material/Button';
import useMediaQuery from '@mui/material/useMediaQuery';
import { type KeyboardEvent, useCallback, useEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';

import { Tag, VhIcon } from '../../../components/vh';
import { STAFF_FILTERS, type StaffFilter } from '../../../domain/combineDayStaff';
import { ADMIN_ROLE } from '../../../domain/roles';
import { useStaticTranslation } from '../../../hooks/UseTranslation';
import { routes } from '../../../routes';
import { useMeasures } from '../../../stores/MeasuresStore';
import { useUserStore } from '../../../stores/UserStore';
import { VhThemeProvider } from '../../../theme/vh/VhThemeProvider';
import { PageLoading } from '../../states/PageLoading';
import { PageSkeleton } from '../../states/PageSkeleton';
import { announceFailure, clearServerError } from '../../states/serverErrorStrip';

import { CancelDialog } from './CancelDialog';
import { ConfirmDialog } from './ConfirmDialog';
import { ContactedDialog } from './ContactedDialog';
import { RequestCards, RequestTable, TicketCards, TicketTable } from './RequestList';
import { ResultsDialog } from './ResultsDialog';
import type { StaffAction } from './StaffActions';
import { PAGE_SIZE, useStaffList } from './useStaffList';

import './staff.css';

const SOURCE = 'combine-day-admin';
/** The table needs about 1100 px; below this width (and on every phone) the rows become cards. */
const COMPACT_QUERY = '(max-width: 1099.95px)';

const TAB_COUNT: Record<StaffFilter, 'open' | 'upcoming' | 'awaitingResults' | 'completed' | 'cancelled' | 'all'> = {
  Open: 'open', Upcoming: 'upcoming', AwaitingResults: 'awaitingResults', Completed: 'completed', Cancelled: 'cancelled', All: 'all',
};
const TAB_KEY: Record<StaffFilter, string> = {
  Open: 'open', Upcoming: 'upcoming', AwaitingResults: 'awaiting', Completed: 'completed', Cancelled: 'cancelled', All: 'all',
};

/**
 * `/admin/combine-day` (G5-C9, p10 A): staff work the requests: mark contacted, book or move, cancel, enter the coach's
 * results. Admin only: anyone else goes home, and nothing is fetched for them. Children's names and parents' phone
 * numbers live in memory only.
 */
export function CombineDayAdminPage() {
  const isInitialized = useUserStore((s) => s.isInitialized);
  const isSignedIn = useUserStore((s) => s.isSignedIn);
  const roles = useUserStore((s) => s.userRoles);
  if (!isInitialized) return <PageLoading />;
  if (!isSignedIn || !roles?.includes(ADMIN_ROLE)) return <Navigate to={routes.home} replace />;
  return <AdminBody />;
}

function AdminBody() {
  const { t } = useStaticTranslation();
  const k = (key: string, options?: Record<string, unknown>) => t(`combineDayStaff.${key}`, options);
  const compact = useMediaQuery(COMPACT_QUERY, { noSsr: true });
  const phone = useMediaQuery('(max-width: 599.95px)', { noSsr: true });
  const { filter, setFilter, skip, setSkip, state, reload } = useStaffList(true);
  const [action, setAction] = useState<StaffAction | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  useMeasures(); // The results form's limits: loaded once, ready by the time a dialog opens.

  // A failed refresh keeps the last list and says so in the announcer strip; recovering (or leaving) clears it.
  const { error, list } = state;
  useEffect(() => {
    if (error && list) announceFailure(error, { source: SOURCE, lead: t('combineDayStaff.refreshFailed'), retry: () => void reload() }, (key, o) => t(key, o));
    else clearServerError(SOURCE);
  }, [error, list, reload, t]);
  useEffect(() => () => clearServerError(SOURCE), []);

  const close = useCallback(() => setAction(null), []);
  const done = useCallback((message: string) => {
    setAction(null);
    setNotice(message);
    void reload();
  }, [reload]);
  const stale = useCallback(() => void reload(), [reload]);

  const onTabKeys = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = STAFF_FILTERS.indexOf(filter);
    const next = e.key === 'ArrowRight' ? (i + 1) % STAFF_FILTERS.length
      : e.key === 'ArrowLeft' ? (i + STAFF_FILTERS.length - 1) % STAFF_FILTERS.length
        : e.key === 'Home' ? 0 : e.key === 'End' ? STAFF_FILTERS.length - 1 : -1;
    if (next < 0) return;
    e.preventDefault();
    setFilter(STAFF_FILTERS[next]);
    tabRefs.current[STAFF_FILTERS[next]]?.focus();
  };

  const rows = list ? (list.filter === 'Upcoming' || list.filter === 'AwaitingResults' ? list.rows.length : list.requests.length) : 0;
  const ticketView = list?.filter === 'Upcoming' || list?.filter === 'AwaitingResults';
  const shown = list && list.filter === filter ? list : null;
  const open = (a: StaffAction) => {
    setNotice(null);
    setAction(a);
  };

  return (
    <VhThemeProvider className={phone ? 'cda-page cda-page--phone' : 'cda-page'}>
      <div className="cda-pad">
        <div className="cda-head">
          <div>
            <h1>{k('title')}</h1>
            <p>{k('intro')}</p>
          </div>
          <Tag variant="new">{k('adminOnly')}</Tag>
        </div>

        <div className="cda-tabs" role="tablist" aria-label={k('tabsLabel')} onKeyDown={onTabKeys}>
          {STAFF_FILTERS.map((f) => {
            const on = f === filter;
            const count = state.counts?.[TAB_COUNT[f]];
            return (
              <button key={f} type="button" role="tab" id={`cda-tab-${f}`} aria-selected={on} aria-controls="cda-panel" tabIndex={on ? 0 : -1}
                className={on ? 'on' : undefined} ref={(el) => { tabRefs.current[f] = el; }} onClick={() => setFilter(f)}>
                {k(`tabs.${TAB_KEY[f]}`)}
                {count !== undefined && <span>{count}</span>}
              </button>
            );
          })}
        </div>

        {notice && (
          <div className="cda-notice" role="status">
            <VhIcon name="check" /><span>{notice}</span>
            <button type="button" className="cda-notice__x" aria-label={k('dismiss')} onClick={() => setNotice(null)}><VhIcon name="close" /></button>
          </div>
        )}

        <div id="cda-panel" role="tabpanel" aria-labelledby={`cda-tab-${filter}`} className="cda-panel" aria-busy={state.refreshing || state.status === 'loading'}>
          {state.status === 'error' && (
            <div className="cda-state" role="alert">
              <VhIcon name="info" />
              <b>{k('loadFailed')}</b>
              <Button variant="contained" color="gold" onClick={() => void reload()}>{k('retry')}</Button>
            </div>
          )}
          {state.status === 'loading' && <PageSkeleton label={t('states.loading')} blocks={2} />}
          {state.status === 'ready' && shown && rows === 0 && (
            <div className="cda-state cda-state--empty">
              <VhIcon name="check" />
              <b>{k(`empty.${TAB_KEY[filter]}.title`)}</b>
              <span>{k(`empty.${TAB_KEY[filter]}.text`)}</span>
            </div>
          )}
          {state.status === 'ready' && shown && rows > 0 && (
            <div className="cda-box">
              {ticketView
                ? (compact ? <TicketCards list={shown} open={open} /> : <TicketTable list={shown} open={open} />)
                : (compact ? <RequestCards requests={shown.requests} open={open} /> : <RequestTable requests={shown.requests} filter={shown.filter} open={open} />)}
            </div>
          )}
          {shown && shown.total > PAGE_SIZE && (
            <nav className="cda-pager" aria-label={k('pagerLabel')}>
              <Button size="small" disabled={skip === 0} onClick={() => setSkip(Math.max(0, skip - PAGE_SIZE))}>{k('previous')}</Button>
              <span>{k('pageOf', { from: skip + 1, to: Math.min(skip + PAGE_SIZE, shown.total), total: shown.total })}</span>
              <Button size="small" disabled={skip + PAGE_SIZE >= shown.total} onClick={() => setSkip(skip + PAGE_SIZE)}>{k('next')}</Button>
            </nav>
          )}
        </div>
      </div>

      {action?.kind === 'contacted' && <ContactedDialog request={action.request} onClose={close} onDone={done} onStale={stale} />}
      {(action?.kind === 'book' || action?.kind === 'move') && (
        <ConfirmDialog request={action.request} mode={action.kind} ticketId={action.ticketId} defaultTimeZoneId={state.defaultTimeZoneId} onClose={close} onDone={done}
          onStale={stale} />
      )}
      {action?.kind === 'cancel' && <CancelDialog request={action.request} ticketId={action.ticketId} onClose={close} onDone={done} onStale={stale} />}
      {action?.kind === 'results' && <ResultsDialog ticket={action.ticket} onClose={close} onDone={done} onStale={stale} />}
    </VhThemeProvider>
  );
}

export default CombineDayAdminPage;
