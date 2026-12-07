import { ART, sportMonogram, words } from './sportPatches';

import './vh.css';

export type SportPatchSize = 'md' | 'lg' | 'xl';

export interface SportPatchProps {
  /** Catalogue key or display name. */
  sport: string;
  /** md 30, lg 44, xl 72 px. */
  size?: SportPatchSize;
  /** Only when the sport name is not written beside the patch. */
  label?: string;
  className?: string;
}

/** The round sport patch: drawn art for 8 sports, a two-letter felt monogram for the rest. */
export function SportPatch({ sport, size = 'md', label, className }: SportPatchProps) {
  const art = ART[words(sport).join('') as keyof typeof ART];
  const cls = ['vh-pt', `vh-pt--${size}`, className].filter(Boolean).join(' ');
  if (art) return <img className={cls} src={art} alt={label ?? ''} width={30} height={30} draggable={false} />;
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true as const };
  return <span className={`${cls} vh-pt--mono`} {...a11y}>{sportMonogram(sport)}</span>;
}
