import { pipsText } from './strings';

import './vh.css';

export interface PipsProps {
  /** How much a sport uses the measure: 0 not used, 1 a little, 2 some, 3 a lot. */
  level: 0 | 1 | 2 | 3;
  label?: string;
  className?: string;
}

export function Pips({ level, label, className }: PipsProps) {
  const name = label ?? pipsText[level];
  if (level === 0) {
    return <span className={['vh-pips', 'vh-pips--none', className].filter(Boolean).join(' ')} role="img" aria-label={name}>—</span>;
  }
  return (
    <span className={['vh-pips', className].filter(Boolean).join(' ')} role="img" aria-label={name}>
      {[0, 1, 2].map((i) => <i key={i} className={i < level ? 'on' : undefined} />)}
    </span>
  );
}
