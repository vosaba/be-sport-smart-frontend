import type { CSSProperties } from 'react';

import { type VhIconName, vhIcons } from './icons/iconData';

export type { VhIconName } from './icons/iconData';

export interface VhIconProps {
  name: VhIconName;
  /** Accessible name. Leave it out when text beside the icon already says the same (the icon is then hidden). */
  label?: string;
  size?: number;
  className?: string;
  style?: CSSProperties;
}

/** One of the design's 70 line icons (24 px grid, 2 px stroke), drawn in the current text colour. */
export function VhIcon({ name, label, size = 20, className, style }: VhIconProps) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true as const };
  return (
    <svg
      className={className ? `vh-ico ${className}` : 'vh-ico'}
      style={style}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
      {...a11y}
      // The bodies are the design's own SVG paths (generated into iconData.ts), not user content.
      dangerouslySetInnerHTML={{ __html: vhIcons[name].body }}
    />
  );
}
