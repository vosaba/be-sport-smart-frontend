import Button from '@mui/material/Button';
import { type FormEvent, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import type { Measure } from '../../api/core';
import { Badge, VhIcon } from '../../components/vh';
import type { AthleteSource, Notation } from '../../domain/athlete';

import type { OpenSlip } from './entrySlipStore';
import type { HowTo } from './howTo';
import { HowToDialog } from './HowToDialog';
import { HowToPanel } from './HowToPanel';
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
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (stamp.saving) return;
    const checked = checkValue(measure, value);
    if (!checked.ok) {
      setProblem(checked.problem);
      firstRef.current?.focus();
      return;
    }
    void stamp.save(stampOf(measure.name, slip.measuredOn, { value: checked.value }), slip.id);
  };

  const mark = (notation: Notation) => {
    if (stamp.saving) return;
    setProblem(null);
    void stamp.save(stampOf(measure.name, slip.measuredOn, { notation }), slip.id);
  };

  const why = <WhyLine points={points} topMover={topMover} t={t} />;
  const actions = (
    <div className="es-acts">
      <Button type="submit" variant="contained" color="gold" className="es-stamp" startIcon={<VhIcon name="check" />} disabled={stamp.saving}>
        {slipText('stampIt', t)}
      </Button>
      <Button type="button" size="small" className="es-sm" startIcon={<VhIcon name="unknown" />} disabled={stamp.saving} onClick={() => mark('NotSure')}>
        {slipText('notSure', t)}
      </Button>
      <Button type="button" size="small" className="es-sm" startIcon={<VhIcon name="skip" />} disabled={stamp.saving} onClick={() => mark('DidntTest')}>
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
  const field = (
    <SlipValueInput measure={measure} label={label} value={value} onChange={change} hint={hint} problem={shownProblem}
      last={last} firstRef={firstRef} t={t} />
  );

  return (
    <div ref={rootRef} className="es-wrap">
      <SlipFrame athlete={source.athlete} label={label} layout={layout} badge={<Badge kind="home" />} measuredOn={slip.measuredOn} today={slip.today} t={t} onClose={onClose}>
        <div className="es-b">
          <HowToPanel howTo={howTo} layout={layout} onOpen={(playNow) => setDialog({ playNow })} t={t} />
          <form className="es-form" onSubmit={submit} noValidate>
            {field}
            {saveError}
            {/* Phone and the sheet: the why line above the actions (design phone 2); the tray keeps it in the aside. */}
            {layout !== 'tray' && why}
            {actions}
            {video}
            {layout === 'sheet' && <SavesItself name={name} t={t} />}
          </form>
          {layout === 'tray' && (
            <div className="es-aside">
              {/* G1-C6 puts the "Right child?" check here (the tray's third column). */}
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
