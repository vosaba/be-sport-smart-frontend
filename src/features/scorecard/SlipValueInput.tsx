import { type Ref, useId } from 'react';

import type { Measure } from '../../api/core';
import { VhIcon } from '../../components/vh';
import { measureUnit } from '../../domain/measures';

import { optionKey } from './copy';
import { slipText } from './slipCopy';
import { BOOLEAN_VALUES, inputKindOf, stepValue } from './slipValue';
import type { Translate } from './translate';

export interface SlipValueInputProps {
  measure: Measure;
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** The hint under the field ("Last stamp: 148 cm on 12 Sep. Between 80 and 230 cm."). */
  hint: string | null;
  /** The inline problem ("That’s outside 80–230 cm. Check the unit?"); the field is marked invalid. */
  problem: string | null;
  /** The last stamped value: the number field's placeholder and the stepper's start. */
  last: string | null;
  /** The first control, for focus on open. */
  firstRef: Ref<HTMLInputElement>;
  t: Translate;
}

/**
 * The slip's value field: number → stepper (− "Decrease" / input `inputmode="decimal"` "Value in {unit}" / + "Increase",
 * step 1, unit; the stepper buttons are 50 × 54); option list → radio buttons, nothing preselected; boolean → Yes / No.
 */
export function SlipValueInput({ measure, label, value, onChange, hint, problem, last, firstRef, t }: SlipValueInputProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errId = `${id}-err`;
  const describedBy = [hint && hintId, problem && errId].filter(Boolean).join(' ') || undefined;
  const kind = inputKindOf(measure);
  const unit = measureUnit(measure.name);

  const hintLine = hint && <p className="es-hint" id={hintId}>{hint}</p>;
  const problemLine = problem && <p className="es-err" id={errId} role="alert"><VhIcon name="info" />{problem}</p>;

  if (kind === 'options' || kind === 'boolean') {
    const options: { value: string; text: string }[] = kind === 'options'
      ? measure.options.map((o) => ({ value: o, text: t(optionKey(measure.name, o), { defaultValue: o }) }))
      : BOOLEAN_VALUES.map((v) => ({ value: v, text: slipText(v === 'true' ? 'yes' : 'no', t) }));
    return (
      <fieldset className="es-field" aria-describedby={describedBy} aria-invalid={problem ? true : undefined}>
        <legend>{label}</legend>
        <div className="es-opts">
          {options.map((o, i) => (
            <label key={o.value} className="es-opt">
              <input type="radio" name={id} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)}
                ref={i === 0 ? firstRef : undefined} />
              {o.text}
            </label>
          ))}
        </div>
        {hintLine}
        {problemLine}
      </fieldset>
    );
  }

  const inputId = `${id}-in`;
  if (kind === 'text') {
    return (
      <div className="es-field">
        <label htmlFor={inputId}>{label}</label>
        <input id={inputId} ref={firstRef} className="es-text" type="text" value={value} onChange={(e) => onChange(e.target.value)}
          aria-describedby={describedBy} aria-invalid={problem ? true : undefined} autoComplete="off" />
        {hintLine}
        {problemLine}
      </div>
    );
  }

  const step = (direction: 1 | -1) => onChange(stepValue(value, direction, measure, last));
  return (
    <div className="es-field">
      <label htmlFor={inputId}>{label}</label>
      <div className={problem ? 'es-unit es-unit--err' : 'es-unit'}>
        <button type="button" className="es-step" aria-label={slipText('decrease', t)} onClick={() => step(-1)}><VhIcon name="minus" /></button>
        <input id={inputId} ref={firstRef} type="text" inputMode="decimal" autoComplete="off" value={value} placeholder={last ?? undefined}
          aria-label={unit ? slipText('valueIn', t, { unit }) : slipText('value', t)}
          aria-describedby={describedBy} aria-invalid={problem ? true : undefined}
          onChange={(e) => onChange(e.target.value)} />
        <button type="button" className="es-step" aria-label={slipText('increase', t)} onClick={() => step(1)}><VhIcon name="plus" /></button>
        {unit && <span className="es-unit__u" aria-hidden="true">{unit}</span>}
      </div>
      {hintLine}
      {problemLine}
    </div>
  );
}
