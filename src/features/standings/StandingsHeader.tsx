import { SharpnessRuler, VhIcon } from '../../components/vh';
import { numberWord } from '../../domain/numberWords';
import type { Translate } from '../../domain/translate';

import {
  lowSharpnessText, phoneRulerLabel, phoneSubText, rulerAria, rulerLabel, rulerLegend, subText, titleCountText, titleText,
} from './standingsCopy';
import type { StandingsBoxes } from './useStandingsData';

export interface StandingsHeaderProps {
  name: string | null;
  total: number | null;
  sharpness: number | null;
  boxes: StandingsBoxes;
  /** Phone: the short header with the slim ruler (p05 A phone 1). */
  phone: boolean;
  t: Translate;
}

/**
 * The page head: "Mia’s standings · 33 sports", "Ranked from Mia’s card. A lower score is a closer match." and the
 * sharpness ruler (desktop, p05 A desktop 1); on phones "Mia’s standings", "33 sports. Lower score, closer match." and
 * the slim ruler (phone 1). "sharper after Combine Day" only while a timed-event box is open.
 */
export function StandingsHeader({ name, total, sharpness, boxes, phone, t }: StandingsHeaderProps) {
  const { homeMax, facilityOpen } = boxes;
  const aria = sharpness === null ? '' : rulerAria(sharpness, homeMax, facilityOpen, t);
  if (phone) {
    return (
      <header className="st-mhead">
        <div>
          <h1>{titleText(name, t)}</h1>
          <p>{phoneSubText(total, t)}</p>
        </div>
        {sharpness === null ? <span className="st-skel st-skel--slim" aria-hidden="true" /> : (
          <SharpnessRuler variant="slim" value={sharpness} homeMax={homeMax} label={phoneRulerLabel(facilityOpen, t)} ariaLabel={aria} />
        )}
      </header>
    );
  }
  return (
    <header className="st-head">
      <div>
        <h1>{titleText(name, t)}{total !== null && <span className="st-head__of"> {titleCountText(total, t)}</span>}</h1>
        <p>{subText(name, t)}</p>
      </div>
      <div className="st-head__sharp">
        {sharpness === null ? <span className="st-skel st-skel--ruler" aria-hidden="true" /> : (
          <SharpnessRuler value={sharpness} homeMax={homeMax} label={rulerLabel(t)} legend={rulerLegend(homeMax, facilityOpen, t)} ariaLabel={aria} />
        )}
      </div>
    </header>
  );
}

/** "Built from 4 boxes. With five home boxes still open …" (p05 A detail "Low sharpness"); only while a home box is open. */
export function LowSharpnessNote({ boxes, t }: { boxes: StandingsBoxes; t: Translate }) {
  if (boxes.open < 1) return null;
  return (
    <p className="st-note">
      <VhIcon name="info" />
      <span>{lowSharpnessText(boxes.filled, boxes.open, numberWord(boxes.open, t), t)}</span>
    </p>
  );
}
