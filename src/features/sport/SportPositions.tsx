import { RankChip, Tag } from '../../components/vh';
import { athleteColourStyle } from '../../components/vh/athleteColour';
import type { RankedPositionRow } from '../../domain/athlete';
import type { Translate } from '../../domain/translate';
import type { AthleteColour, RankTier } from '../../theme/vh/tokens';

import { sdText } from './sportDetailCopy';

export interface SportPositionsProps {
  positions: RankedPositionRow[];
  positionName: (key: string) => string;
  ordinal: (n: number) => string;
  colour: AthleteColour | null;
  tierLabel: (tier: RankTier) => string;
  playsLabel: string;
  t: Translate;
}

/**
 * "Positions" (groups only; p06 A): every position in B4's order, "1st of 6 positions", the short name, "Plays" on the
 * played one (row tinted in the athlete's colour), the glyph chip and the score. The full list (at most six).
 */
export function SportPositions({ positions, positionName, ordinal, colour, tierLabel, playsLabel, t }: SportPositionsProps) {
  if (positions.length === 0) return null;
  return (
    <section className="sd-sec">
      <h3>{sdText('positions', t)}</h3>
      <ol className="sd-pos" style={colour ? athleteColourStyle(colour) : undefined}>
        {positions.map((p) => (
          <li key={p.key} className={p.played ? 'sd-pos__row sd-pos__row--on' : 'sd-pos__row'}>
            <span className="sd-pos__o"><b>{p.rankInGroup === null ? '—' : ordinal(p.rankInGroup)}</b> {sdText('positionPlace', t, { n: p.groupSize })}</span>
            <span className="sd-pos__n">
              {positionName(p.key)}
              {p.played && <Tag variant="plays" colour={colour ?? undefined}>{playsLabel}</Tag>}
            </span>
            <RankChip tier={p.tier} label={tierLabel(p.tier)} short />
            <span className="sd-scv">{p.score === null ? '—' : p.score.toFixed(2)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
