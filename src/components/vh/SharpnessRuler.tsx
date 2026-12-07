import './vh.css';

export interface SharpnessRulerProps {
  /** 0 to 100. */
  value: number;
  /** full: label, value and legend (scorecard). slim: a thinner bar, short label, no legend (family cards). */
  variant?: 'full' | 'slim';
  /** On a navy panel (the strip, the standings head). */
  inverse?: boolean;
  /** Points the home boxes can reach; the rest is the Combine Day zone. */
  homeMax?: number;
  label?: string;
  legend?: [string, string] | null;
  /** Accessible description; defaults to the design's sentence. */
  ariaLabel?: string;
  className?: string;
}

const clamp = (n: number) => Math.min(100, Math.max(0, Math.round(n)));

/** Ranking sharpness: a twill ruler, gold up to the value, the Combine Day share hatched at the end. */
export function SharpnessRuler({
  value, variant = 'full', inverse = false, homeMax = 65, label, legend, ariaLabel, className,
}: SharpnessRulerProps) {
  const v = clamp(value);
  const home = clamp(homeMax);
  const slim = variant === 'slim';
  const text = label ?? (slim ? 'Sharpness' : 'Ranking sharpness');
  const leg = legend === undefined ? (slim ? null : ([`home boxes: up to ${home}`, 'Combine Day adds the rest'] as [string, string])) : legend;
  const cls = ['vh-sharp', slim && 'vh-sharp--slim', inverse && 'vh-sharp--inv', className].filter(Boolean).join(' ');
  return (
    <div className={cls} role="img"
      aria-label={ariaLabel ?? `${text} ${v} out of 100. Home boxes add up to ${home}, Combine Day adds the rest.`}>
      <div className="vh-sharp__row"><b>{text}</b><span>{v}/100</span></div>
      <div className="vh-sharp__bar">
        <u className="vh-sharp__zone" style={{ width: `${100 - home}%` }} />
        <i className="vh-sharp__fill" style={{ width: `${v}%` }} />
        <s className="vh-sharp__ticks" />
      </div>
      {leg && <div className="vh-sharp__legend"><span>{leg[0]}</span><span>{leg[1]}</span></div>}
    </div>
  );
}
