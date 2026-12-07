import './vh.css';

export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Accessible name; or point at visible text with labelledBy. */
  label?: string;
  labelledBy?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
}

/** An on/off switch (.tog, notification settings). Drawn 44 x 26; the button is 44 x 44. */
export function Switch({ checked, onChange, label, labelledBy, disabled, id, className }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      id={id}
      aria-checked={checked}
      aria-label={labelledBy ? undefined : label}
      aria-labelledby={labelledBy}
      disabled={disabled}
      className={className ? `vh-tog ${className}` : 'vh-tog'}
      onClick={() => onChange(!checked)}
    >
      <span className="vh-tog__track" aria-hidden="true"><i /></span>
    </button>
  );
}
