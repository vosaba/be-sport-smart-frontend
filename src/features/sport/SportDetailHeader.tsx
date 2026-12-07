import type { ReactNode } from 'react';

import { RankChip, SportPatch, Tag } from '../../components/vh';
import type { RankedSportRow } from '../../domain/athlete';
import type { Translate } from '../../domain/translate';
import type { AthleteColour, RankTier } from '../../theme/vh/tokens';

import { rankLineText, scoreLineText } from './sportDetailCopy';

export interface SportDetailHeaderProps {
  sportKey: string;
  sportName: string;
  row: RankedSportRow | null;
  total: number | null;
  name: string | null;
  colour: AthleteColour | null;
  tierLabel: (tier: RankTier) => string;
  playsLabel: string;
  /** The heading's id (the panel and dialog are named by their own label; this one is for links into it). */
  headingId?: string;
  /** Over the list: the close button. */
  close?: ReactNode;
  t: Translate;
}

/**
 * The navy header (p06 A): the sport patch, "No. 2 of 33 for Leo" ("Not ranked yet for Leo" without a rank), the sport
 * name, the recommendation chip, "score 2.10" and "Plays" when the athlete plays it.
 */
export function SportDetailHeader({ sportKey, sportName, row, total, name, colour, tierLabel, playsLabel, headingId, close, t }: SportDetailHeaderProps) {
  const score = row ? scoreLineText(row.score, t) : null;
  return (
    <div className="sd-head">
      <SportPatch sport={sportKey} size="xl" />
      <div className="sd-head__txt">
        <div className="sd-k">{rankLineText(row?.rank ?? null, total, name, t)}</div>
        <h2 id={headingId} tabIndex={-1}>{sportName}</h2>
        {row && (
          <div className="sd-ch">
            <RankChip tier={row.tier} label={tierLabel(row.tier)} />
            {score && <span className="sd-scv">{score}</span>}
            {row.played && <Tag variant="plays" colour={colour ?? undefined}>{playsLabel}</Tag>}
          </div>
        )}
      </div>
      {close}
    </div>
  );
}
