// Three of the design's icons that the shared set (components/vh/icons) doesn't have: send, eye-off, hourglass.
import type { SVGProps } from 'react';

const BODIES = {
  send: '<path d="M21 3L10.5 13.5M21 3l-6.5 18-4-7.5-7.5-4z"/>',
  'eye-off': '<path d="M3.5 3.5l17 17M10.4 5.7A9.3 9.3 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-2.7 3.5M6.6 7.3A16.5 16.5 0 0 0 2.5 12S6 18.5 12 18.5a9.4 9.4 0 0 0 3.9-.8M9.9 9.9a2.9 2.9 0 0 0 4.1 4.1"/>',
  hourglass: '<path d="M6.5 3.5h11M6.5 20.5h11M8 3.5c0 5 8 5.5 8 8.5s-8 3.5-8 8.5M16 3.5c0 5-8 5.5-8 8.5s8 3.5 8 8.5"/>',
} as const;

export type AuthIconName = keyof typeof BODIES;

/** Same drawing rules as VhIcon (24 px grid, 2 px stroke, current colour); hidden from screen readers. */
export function AuthIcon({ name, size = 18, ...rest }: { name: AuthIconName; size?: number } & Omit<SVGProps<SVGSVGElement>, 'name'>) {
  return (
    <svg className="vh-ico" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...rest}
      dangerouslySetInnerHTML={{ __html: BODIES[name] }} />
  );
}
