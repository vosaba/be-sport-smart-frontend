import './vh.css';

export type StampKind = 'ns' | 'dnt' | 'coach';

const TEXT: Record<StampKind, { mark: string; note: string; label: string }> = {
  ns: { mark: 'NS', note: 'not sure', label: 'Not sure' },
  dnt: { mark: 'DNT', note: 'didn’t test', label: 'Didn’t test' },
  coach: { mark: 'COACH', note: '', label: 'Measured by a coach' },
};

export interface StampProps {
  kind: StampKind;
  /** NS and DNT without the small note beside them. */
  short?: boolean;
  label?: string;
  note?: string;
  className?: string;
}

/**
 * The notation a box can carry: NS (not sure) and DNT (didn't test), written in the display face, and the COACH
 * stamp for values measured at Combine Day. The plain check ("stamped") and lock ("from the profile") are in Marks.
 */
export function Stamp({ kind, short = false, label, note, className }: StampProps) {
  const t = TEXT[kind];
  if (kind === 'coach') {
    return (
      <span className={['vh-stamp', 'vh-stamp--coach', className].filter(Boolean).join(' ')} role="img" aria-label={label ?? t.label}>
        {t.mark}
      </span>
    );
  }
  return (
    <span className={['vh-notation', `vh-notation--${kind}`, className].filter(Boolean).join(' ')} role="img" aria-label={label ?? t.label}>
      {t.mark}
      {!short && <em>{note ?? t.note}</em>}
    </span>
  );
}
