import type { CSSProperties } from 'react';

import type { AthleteColour } from '../../theme/vh/tokens';

/** Sets --kc, the athlete colour the vh- styles read, from an athlete colour token. */
export function athleteColourStyle(colour: AthleteColour, style?: CSSProperties): CSSProperties {
  return { ...style, ['--kc' as string]: `var(--athlete-${colour})` } as CSSProperties;
}
