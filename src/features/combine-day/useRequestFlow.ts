// The request being made on /combine-day (G5-C8): who is ticked, the days, the ZIP code and the phone, the step, and
// sending. Step 1 is the page itself (the ticks on the athletes' cards). Nothing here writes an athlete's name into
// the address. The form keeps what was typed when a send fails.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { apiErrorParts } from '../../helpers/apiErrors';
import { useCombineDayStore } from '../../stores/CombineDayStore';

import { phoneProblem, zipValid } from './copy';
import { type CombineDayRequest, DAYS, type Day } from './types';

export type FlowStage = 'details' | 'confirm' | 'sent';

export interface FieldErrors {
  zip: boolean;
  days: boolean;
  phone: 'digits' | 'chars' | null;
}

/** What went wrong when sending, in the words the form needs. */
export type SendProblem =
  | { kind: 'already'; athleteIds: string[]; requestedOn: string | null }
  | { kind: 'limit' }
  | { kind: 'offline' }
  | { kind: 'other'; error: unknown };

export interface RequestFlow {
  ticked: string[];
  stage: FlowStage;
  days: Day[];
  zip: string;
  phone: string;
  /** Field errors show once the parent tried to go on. */
  showErrors: boolean;
  errors: FieldErrors;
  sending: boolean;
  problem: SendProblem | null;
  /** The athletes of the request just sent, for the receipt. */
  sentIds: string[];
  /** The phone's full-screen steps are open. */
  phoneOpen: boolean;
  toggle: (athleteId: string) => void;
  setDays: (days: Day[]) => void;
  setZip: (zip: string) => void;
  setPhone: (phone: string) => void;
  /** Step 2 → 3 (only when the fields are right). */
  next: () => boolean;
  back: () => void;
  send: () => Promise<void>;
  openPhone: () => void;
  closePhone: () => void;
  /** Starts a request with one athlete ticked ("Request again"). */
  startWith: (athleteId: string) => void;
}

const sortDays = (days: Day[]): Day[] => DAYS.filter((d) => days.includes(d));

const idList = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.filter((v): v is string => typeof v === 'string');
  return typeof value === 'string' ? value.split(',').map((s) => s.trim()).filter(Boolean) : [];
};

/**
 * `selectable` are the athletes who can be ticked (no open ticket); `preselect` is `?a=` / router state `requestFor`
 * (ticked once, when the athlete can be).
 */
export function useRequestFlow(options: {
  selectable: readonly string[]; preselect: string | null; newest: CombineDayRequest | null;
  /** The family's only athlete, when they can be ticked: step 1 is answered already. */
  solo: string | null;
}): RequestFlow {
  const { selectable, preselect, newest, solo } = options;
  const [ticked, setTicked] = useState<string[]>([]);
  const [stage, setStage] = useState<FlowStage>('details');
  const [days, setDaysState] = useState<Day[]>([]);
  const [zip, setZipState] = useState('');
  const [phone, setPhoneState] = useState('');
  const [showErrors, setShowErrors] = useState(false);
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<SendProblem | null>(null);
  const [sentIds, setSentIds] = useState<string[]>([]);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const touched = useRef({ zip: false, phone: false });
  const preselected = useRef(false);

  // ZIP and phone start as the newest request had them, unless the parent has typed already.
  useEffect(() => {
    if (!newest) return;
    if (!touched.current.zip) setZipState((z) => z || newest.zip);
    if (!touched.current.phone) setPhoneState((p) => p || newest.phone);
  }, [newest]);

  // `?a=` and router state: tick that athlete once, when they can be ticked.
  useEffect(() => {
    if (preselected.current || !preselect) return;
    if (selectable.includes(preselect)) {
      preselected.current = true;
      setTicked([preselect]);
    }
  }, [preselect, selectable]);

  // Someone who can no longer be ticked (a request just opened for them, or they were deleted) drops out.
  useEffect(() => {
    setTicked((current) => {
      const kept = current.filter((id) => selectable.includes(id));
      return kept.length === current.length ? current : kept;
    });
  }, [selectable]);

  // One athlete in the family: step 1 is answered (design "One athlete").
  useEffect(() => {
    if (solo && stage !== 'sent') setTicked((current) => (current.length === 1 && current[0] === solo ? current : [solo]));
  }, [solo, stage]);

  const errors = useMemo<FieldErrors>(() => ({
    zip: !zipValid(zip),
    days: days.length === 0,
    phone: phone.trim() === '' ? 'digits' : phoneProblem(phone),
  }), [zip, days, phone]);
  const valid = !errors.zip && !errors.days && !errors.phone && ticked.length > 0;

  const toggle = useCallback((athleteId: string) => {
    setProblem(null);
    const next = ticked.includes(athleteId) ? ticked.filter((id) => id !== athleteId) : [...ticked, athleteId];
    // Ticking after a send starts a new request; nobody ticked closes the bar and the steps start over.
    setStage('details');
    if (next.length === 0) { setShowErrors(false); setPhoneOpen(false); }
    setTicked(selectable.filter((id) => next.includes(id)));
  }, [selectable, ticked]);

  const startWith = useCallback((athleteId: string) => {
    setProblem(null);
    setStage('details');
    setTicked([athleteId]);
  }, []);

  const next = useCallback(() => {
    setShowErrors(true);
    if (!valid) return false;
    setShowErrors(false);
    setStage('confirm');
    return true;
  }, [valid]);

  const back = useCallback(() => { setProblem(null); setStage('details'); }, []);

  const send = useCallback(async () => {
    if (!valid || sending) return;
    setSending(true);
    setProblem(null);
    try {
      await useCombineDayStore.getState().create({ athleteIds: ticked, zip: zip.trim(), preferredDays: sortDays(days), phone: phone.trim() });
      setSentIds(ticked);
      setTicked([]);
      setStage('sent');
      setPhoneOpen(false);
      setShowErrors(false);
    } catch (error) {
      const { kind, code, data } = apiErrorParts(error);
      if (code === 'CombineDayAlreadyRequested') {
        const ids = idList(data.athleteIds);
        const on = data.requestedOn;
        setProblem({ kind: 'already', athleteIds: ids, requestedOn: typeof on === 'string' ? on : null });
        // Step 1 refreshes: the list shows who has a request now, and they leave this one.
        void useCombineDayStore.getState().load();
        setTicked((current) => current.filter((id) => !ids.includes(id)));
        setStage('details');
      } else if (code === 'CombineDayRequestLimit') {
        setProblem({ kind: 'limit' });
      } else if (code === 'ZipInvalid' || code === 'PhoneInvalid' || code === 'PreferredDaysInvalid') {
        setShowErrors(true);
        setStage('details');
        setProblem({ kind: 'other', error });
      } else if (kind === 'offline') {
        setProblem({ kind: 'offline' });
      } else {
        setProblem({ kind: 'other', error });
      }
    } finally {
      setSending(false);
    }
  }, [valid, sending, ticked, zip, days, phone]);

  return {
    ticked, stage, days, zip, phone, showErrors, errors, sending, problem, sentIds, phoneOpen,
    toggle, startWith, next, back, send,
    setDays: (value) => { setDaysState(sortDays(value)); },
    setZip: (value) => { touched.current.zip = true; setZipState(value); },
    setPhone: (value) => { touched.current.phone = true; setPhoneState(value); },
    openPhone: () => setPhoneOpen(true),
    closePhone: () => { setPhoneOpen(false); setStage('details'); setProblem(null); },
  };
}
