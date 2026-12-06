import Button from '@mui/material/Button';
import { type FormEvent, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import type { Measure } from '../../api/core';
import { Badge, VhIcon } from '../../components/vh';
import type { AthleteSource, Notation, StampInput } from '../../domain/athlete';
import { focusAthleteSwitcher, useCanSwitchAthlete } from '../shell/athleteSwitcher';

import { closeEntrySlip, type OpenSlip } from './entrySlipStore';
import type { HowTo } from './howTo';
import { HowToDialog } from './HowToDialog';
import { HowToPanel } from './HowToPanel';
import type { RightChildFlag } from './rightChild';
import { RightChildCheck } from './RightChildCheck';
import { rightChildFlag } from './rightChildInput';
import { slipText } from './slipCopy';
import { SlipFrame, type SlipLayout } from './SlipFrame';
import { checkValue, lastStampText, prefillFromRow, problemText, rangeText, stampOf, type ValueProblem } from './slipValue';
import { SlipValueInput } from './SlipValueInput';
import type { Translate } from './translate';
import { useStampSave } from './useStampSave';

export interface EntrySlipProps {
  slip: OpenSlip;
  source: AthleteSource;
  measure: Measure;
  label: string;
  /** B2's points for the box ("+{points} sharpness."); 0 hides it. */
  points: number;
  /** One of C2's topMovers ("One of the three boxes that move the standings most."). */
  topMover: boolean;
  howTo: HowTo;
  layout: SlipLayout;
  t: Translate;
  onClose: () => void;
}

/** The why line: "+10 sharpness. One of the three boxes that move the standings most." */
export function WhyLine({ points, topMover, t }: { points: number; topMover: boolean; t: Translate }) {
  if (points <= 0 && !topMover) return null;
  return (
    <p className="es-why">
      <VhIcon name="sharpen" />
      <span>
        {points > 0 && <b>{slipText('why', t, { points })}</b>}
        {topMover && <>{points > 0 && ' '}{slipText('mover', t)}</>}
      </span>
    </p>
  );
}

/** "Stamps save to Mia’s card by themselves." */
export function SavesItself({ name, t }: { name: string | null; t: Translate }) {
  return (
    <p className="es-last">
      <VhIcon name="saved" />
      {name ? slipText('savesItself', t, { name }) : slipText('savesItselfNoName', t)}
    </p>
  );
}

/**
 * The entry slip for one home box (G1-C5): how-to · form · aside. Opens with that day's value when one exists, else
 * empty with the "Last stamp" hint; out of range blocks the save; "Stamp it", "Not sure", "Didn’t test" save through
 * the source (useStampSave). Focus goes to the field when it opens.
 * G1-C6: "Stamp it" first runs the "Right child?" check; a flagged value shows the check (the tray's third column, or
 * above the actions) and waits for "Yes, stamp it for Mia" or "No, switch athlete". Editing the value hides it.
 */
export function EntrySlip({ slip, source, measure, label, points, topMover, howTo, layout, t, onClose }: EntrySlipProps) {
  const name = source.athlete?.name ?? null;
  const latest = source.latest[measure.name];
  const prefill = useMemo(() => prefillFromRow(latest, slip.measuredOn), [latest, slip.measuredOn]);
  const [value, setValue] = useState(prefill?.value ?? '');
  const [problem, setProblem] = useState<ValueProblem | null>(null);
  const [dialog, setDialog] = useState<{ playNow: boolean } | null>(null);
  const firstRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const stamp = useStampSave(source, t);
  const phone = layout === 'phone';
  const canSwitch = useCanSwitchAthlete() && source.kind === 'signedIn';
  const [check, setCheck] = useState<{ flag: RightChildFlag; stamp: StampInput } | null>(null);
  const [checking, setChecking] = useState(false);
  const checkRun = useRef(0);
  const checkRef = useRef<HTMLDivElement>(null);
  const busy = stamp.saving || checking;

  // The check takes focus when it appears, so keyboard and screen reader users meet it first.
  useEffect(() => {
    if (check) checkRef.current?.focus({ preventScroll: layout === 'tray' });
  }, [check, layout]);

  // Another day's slip (G3's dated entries): that day's value comes from the history, when the parent hasn't typed yet.
  const { loadHistory } = source;
  useEffect(() => {
    if (prefill || !latest?.measuredOn || slip.measuredOn === latest.measuredOn || slip.measuredOn === slip.today) return undefined;
    let live = true;
    loadHistory().then((rows) => {
      const day = rows.filter((r) => r.measure === measure.name && r.measuredOn === slip.measuredOn);
      const row = day[day.length - 1];
      const found = prefillFromRow(row, slip.measuredOn);
      if (live && found) setValue((v) => (v === '' ? found.value : v));
    }).catch(() => undefined);
    return () => { live = false; };
  }, [prefill, latest, slip.measuredOn, slip.today, measure.name, loadHistory]);

  // Focus goes to the field; the tray scrolls into view.
  useLayoutEffect(() => {
    firstRef.current?.focus({ preventScroll: layout === 'tray' });
    if (layout === 'tray') rootRef.current?.firstElementChild?.scrollIntoView?.({ block: 'nearest' });
  }, [layout]);

  const last = latest && !latest.notation && latest.source !== 'Profile' ? latest.value : null;
  const hint = [lastStampText(latest, t), phone ? null : rangeText(measure, t)].filter(Boolean).join(' ') || null;
  const shownProblem = problem ? problemText(problem, measure, t) : null;

  const change = (v: string) => {
    setValue(v);
    setProblem(null);
    stamp.clearError();
    // Editing the value hides the check (and drops a check still being worked out).
    checkRun.current++;
    setCheck(null);
    setChecking(false);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || check) return;
    const checked = checkValue(measure, value);
    if (!checked.ok) {
      setProblem(checked.problem);
      firstRef.current?.focus();
      return;
    }
    const next = stampOf(measure.name, slip.measuredOn, { value: checked.value });
    const run = ++checkRun.current;
    setChecking(true);
    const flag = await rightChildFlag(source, measure.name, checked.value, slip.measuredOn).catch(() => null);
    if (run !== checkRun.current) return;
    setChecking(false);
    if (flag) {
      setCheck({ flag, stamp: next });
      return;
    }
    void stamp.save(next, slip.id);
  };

  const confirm = () => {
    if (!check || stamp.saving) return;
    const confirmed = check.stamp;
    setCheck(null);
    void stamp.save(confirmed, slip.id);
  };

  const decline = () => {
    if (!canSwitch) {
      onClose();
      return;
    }
    // Nothing is stamped; the parent picks the right athlete in the tabs (or the phone avatars).
    closeEntrySlip({ saved: false }, { id: slip.id, restoreFocus: false });
    setTimeout(() => focusAthleteSwitcher(), 0);
  };

  const mark = (notation: Notation) => {
    if (busy) return;
    setProblem(null);
    checkRun.current++;
    setCheck(null);
    void stamp.save(stampOf(measure.name, slip.measuredOn, { notation }), slip.id);
  };

  const why = <WhyLine points={points} topMover={topMover} t={t} />;
  const actions = (
    <div className="es-acts">
      <Button type="submit" variant="contained" color="gold" className="es-stamp" startIcon={<VhIcon name="check" />} disabled={busy || check !== null}>
        {slipText('stampIt', t)}
      </Button>
      <Button type="button" size="small" className="es-sm" startIcon={<VhIcon name="unknown" />} disabled={busy} onClick={() => mark('NotSure')}>
        {slipText('notSure', t)}
      </Button>
      <Button type="button" size="small" className="es-sm" startIcon={<VhIcon name="skip" />} disabled={busy} onClick={() => mark('DidntTest')}>
        {slipText('didntTest', t)}
      </Button>
    </div>
  );
  const video = !phone && howTo.videoId && (
    <button type="button" className="es-link vh-hit" onClick={() => setDialog({ playNow: true })}>
      <VhIcon name="video" />{slipText('watchVideo', t)}
    </button>
  );
  const saveError = stamp.error && <p className="es-err" role="alert"><VhIcon name="info" />{stamp.error}</p>;
  const rightChild = check && (
    <RightChildCheck ref={checkRef} flag={check.flag} name={name} canSwitch={canSwitch} t={t} onYes={confirm} onNo={decline} />
  );
  const field = (
    <SlipValueInput measure={measure} label={label} value={value} onChange={change} hint={hint} problem={shownProblem}
      last={last} firstRef={firstRef} t={t} />
  );

  return (
    <div ref={rootRef} className="es-wrap">
      <SlipFrame athlete={source.athlete} label={label} layout={layout} badge={<Badge kind="home" />} measuredOn={slip.measuredOn} today={slip.today} t={t} onClose={onClose}>
        <div className="es-b">
          <HowToPanel howTo={howTo} layout={layout} onOpen={(playNow) => setDialog({ playNow })} t={t} />
          <form className="es-form" onSubmit={(e) => { void submit(e); }} noValidate>
            {field}
            {saveError}
            {/* Phone and the sheet: "Right child?" and the why line above the actions (design phone 2, h2 and v
                modes); the tray keeps both in the aside. */}
            {layout !== 'tray' && rightChild}
            {layout !== 'tray' && why}
            {actions}
            {video}
            {layout === 'sheet' && <SavesItself name={name} t={t} />}
          </form>
          {layout === 'tray' && (
            <div className="es-aside">
              {/* "Right child?" takes the tray's third column, beside the field it questions (design detail). */}
              {rightChild}
              {why}
              <SavesItself name={name} t={t} />
            </div>
          )}
        </div>
      </SlipFrame>
      <HowToDialog open={dialog !== null} onClose={() => setDialog(null)} howTo={howTo} label={label} playNow={dialog?.playNow ?? false} t={t} />
    </div>
  );
}
