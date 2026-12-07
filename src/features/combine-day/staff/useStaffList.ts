import { useCallback, useEffect, useRef, useState } from 'react';

import { combineDayStaffApi } from '../../../api/combineDayStaff';
import type { StaffCounts, StaffFilter, StaffList } from '../../../domain/combineDayStaff';

export const PAGE_SIZE = 50;

export interface StaffListState {
  /** loading: nothing to show yet for this tab; ready: the list (a refresh may be running); error: the first load failed. */
  status: 'loading' | 'ready' | 'error';
  list: StaffList | null;
  /** The last tab counts, kept while another tab loads. */
  counts: StaffCounts | null;
  /** A refetch is running (after an action, a retry). */
  refreshing: boolean;
  /** The failure of the latest fetch, whether or not an older list is still shown. */
  error: unknown;
  defaultTimeZoneId: string;
}

/**
 * The staff list for one filter tab and page (G5-C9). It is held in memory only: children's names and parents' phone
 * numbers are never written to localStorage or sessionStorage. A failed refetch keeps the last list and says so (the
 * page announces it); the latest answer wins when fetches overlap.
 */
export function useStaffList(enabled: boolean) {
  const [filter, setFilterState] = useState<StaffFilter>('Open');
  const [skip, setSkip] = useState(0);
  const [state, setState] = useState<StaffListState>({
    status: 'loading', list: null, counts: null, refreshing: false, error: null, defaultTimeZoneId: 'America/New_York',
  });
  const seq = useRef(0);

  const fetchList = useCallback(async (nextFilter: StaffFilter, nextSkip: number, keepRows: boolean) => {
    const mine = ++seq.current;
    setState((s) => ({ ...s, status: keepRows && s.list ? 'ready' : 'loading', refreshing: keepRows, list: keepRows ? s.list : null, error: null }));
    try {
      const list = await combineDayStaffApi.list(nextFilter, nextSkip, PAGE_SIZE);
      if (mine !== seq.current) return;
      // A page past the end (rows were cancelled or completed meanwhile): step back to the last one.
      const rows = list.filter === 'Upcoming' || list.filter === 'AwaitingResults' ? list.rows.length : list.requests.length;
      if (rows === 0 && nextSkip > 0 && list.total > 0) {
        setSkip(Math.max(0, Math.floor((list.total - 1) / PAGE_SIZE) * PAGE_SIZE));
        return;
      }
      setState({ status: 'ready', list, counts: list.counts, refreshing: false, error: null, defaultTimeZoneId: list.defaultTimeZoneId });
    } catch (error) {
      if (mine !== seq.current) return;
      setState((s) => ({ ...s, status: s.list ? 'ready' : 'error', refreshing: false, error }));
    }
  }, []);

  useEffect(() => {
    if (enabled) void fetchList(filter, skip, false);
    return () => {
      seq.current += 1;
    };
  }, [enabled, filter, skip, fetchList]);

  const setFilter = useCallback((next: StaffFilter) => {
    setSkip(0);
    setFilterState(next);
  }, []);

  /** Refetches the shown page without blanking it (after an action, or "Try again"). */
  const reload = useCallback(() => fetchList(filter, skip, true), [fetchList, filter, skip]);

  return { filter, setFilter, skip, setSkip, state, reload };
}
