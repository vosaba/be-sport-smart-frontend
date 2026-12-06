import type { ReactNode } from 'react';

import { FilterChip } from '../../components/vh';
import type { Gender } from '../../domain/athlete';
import type { Translate } from '../../domain/translate';

import { filtersName, highlightChipText, highlightLineText, type MarkedSport, noPlaysText, positionsChipText } from './standingsCopy';

export interface StandingsFiltersProps {
  name: string | null;
  gender: Gender | null;
  total: number;
  highlight: boolean;
  onHighlight: (on: boolean) => void;
  showPositions: boolean;
  onShowPositions: (on: boolean) => void;
  /** The athlete's sports, for the highlight line. */
  marked: MarkedSport[];
  /** Opens G4's editor for this athlete (signed-in only); without it the no-plays line has no link. */
  onEditProfile?: () => void;
  /** C5: the desktop note "Tick 2 or 3 sports to compare them." at the end of the chip row. */
  extra?: ReactNode;
  t: Translate;
}

/**
 * The two chips (README decision 2: "Highlight Mia’s sports" marks the athlete's sports and never hides a row; "Show
 * positions" opens every group), toggle buttons with aria-pressed, and the line under them while highlighting.
 */
export function StandingsFilters({
  name, gender, total, highlight, onHighlight, showPositions, onShowPositions, marked, onEditProfile, extra, t,
}: StandingsFiltersProps) {
  let line: ReactNode = null;
  if (highlight) {
    const text = highlightLineText(name, gender, marked, total, t);
    if (text) line = text;
    else {
      const { lead, add } = noPlaysText(name, gender, t);
      line = (
        <>
          {lead}{' '}
          {onEditProfile ? <button type="button" className="st-lkbtn" onClick={onEditProfile}>{add}</button> : add}
        </>
      );
    }
  }
  return (
    <>
      <div className="st-filters" role="group" aria-label={filtersName(t)}>
        <FilterChip pressed={highlight} icon={highlight ? 'check' : 'user'} onClick={() => onHighlight(!highlight)}>
          {highlightChipText(name, t)}
        </FilterChip>
        <FilterChip pressed={showPositions} icon={showPositions ? 'check' : 'grip'} onClick={() => onShowPositions(!showPositions)}>
          {positionsChipText(t)}
        </FilterChip>
        {extra}
      </div>
      {/* Always in the page (empty when off), so screen readers hear the line when it appears. */}
      <p className={line === null ? 'st-hline st-hline--empty' : 'st-hline'} aria-live="polite">{line}</p>
    </>
  );
}
