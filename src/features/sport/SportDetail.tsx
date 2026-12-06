import Button from '@mui/material/Button';
import { type ReactNode, useCallback } from 'react';

import { now } from '../../domain/clock';
import { isoDate } from '../../domain/dates';
import type { CatalogueEntry } from '../../domain/sports/catalogue';
import { useMeasureHelpers } from '../../hooks/useMeasureHelpers';
import { useSportName } from '../../hooks/useSportName';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { useAthleteStore } from '../../stores/AthleteStore';
import type { RankTier } from '../../theme/vh/tokens';
import type { CombineDayStatus } from '../combine-day/combineDayStatus';
import { openEdit } from '../family/athletes/athleteEditorStore';
import { openEntrySlip } from '../scorecard/entrySlipStore';
import { playsText, stateText } from '../standings/standingsCopy';
import type { StandingsData } from '../standings/useStandingsData';

import { MeasureStateCell } from './MeasureStateCell';
import { SportActions, type SportActionsProps, type SportPanelMode } from './SportActions';
import { SportCombineDay } from './SportCombineDay';
import { sdText } from './sportDetailCopy';
import { SportDetailHeader } from './SportDetailHeader';
import { SportPositions } from './SportPositions';
import { SportUses } from './SportUses';
import { SportVerdict } from './SportVerdict';
import { useSportDetail, useT } from './useSportDetail';

export interface SportDetailProps {
  data: StandingsData;
  /** The sport (a position's address redirects to its sport before this draws). */
  entry: CatalogueEntry;
  mode: SportPanelMode;
  /** Over the list: the close button in the header. */
  close?: ReactNode;
  headingId?: string;
  /** G5's Combine Day status; until G5-C8 the stub's (none). */
  combineDay?: CombineDayStatus;
  /** Tests fill C5's and C6's slots here. */
  slots?: SportActionsProps['slots'];
}

/**
 * One sport for the current athlete (G2-C4; p06 A), the same in all three places: header, the kind verdict with the
 * shared-sport line, positions, what the sport uses, Combine Day and the actions row. Reads the athlete only through
 * the Standings data (useCurrentAthlete()), so G6's guest and shared sources need nothing here.
 */
export function SportDetail({ data, entry, mode, close, headingId, combineDay, slots }: SportDetailProps) {
  const t = useT();
  const { t: ts } = useStaticTranslation();
  const { positionName, ordinal } = useSportName();
  const { icon } = useMeasureHelpers();
  const model = useSportDetail(data, entry, combineDay);
  const { source } = data;
  const { athlete, row, verdict } = model;
  const name = athlete?.name ?? null;
  const colour = athlete?.colour ?? null;
  const tierLabel = useCallback((tier: RankTier) => ts(`sport.table.labels.${tier}`), [ts]);
  const plays = playsText(t);

  const athleteId = source.athleteId;
  const onFill = !source.readOnly && athleteId
    ? (measure: string) => { void openEntrySlip({ athleteId, measure, measuredOn: isoDate(now()) }); }
    : undefined;
  const onEditProfile = source.kind === 'signedIn' && athleteId ? () => { void openEdit(athleteId); } : undefined;
  const onShared = (id: string) => { useAthleteStore.getState().selectAthlete(id, 'link'); };

  const header = (
    <SportDetailHeader sportKey={entry.sport.key} sportName={model.sportName} row={row} total={model.total} name={name} colour={colour}
      tierLabel={tierLabel} playsLabel={plays} headingId={headingId} close={close} t={t} />
  );

  if (!row || !verdict) {
    const failed = data.status === 'error';
    const copy = stateText(name, athlete?.gender ?? null, t);
    return (
      <>
        {header}
        {failed ? (
          <div className="sd-sec" role="alert">
            <p>{copy.failedTitle}</p>
            <Button variant="contained" color="gold" size="small" onClick={data.retry}>{copy.retry}</Button>
          </div>
        ) : (
          <div className="sd-sec" role="status" aria-busy="true">
            <span className="sd-sr">{sdText('loading', t, { sport: model.sportName })}</span>
            {[0, 1, 2].map((i) => <span key={i} className="sd-skel" aria-hidden="true" />)}
          </div>
        )}
      </>
    );
  }

  return (
    <>
      {header}
      <SportVerdict verdict={verdict} name={name} colour={colour} shared={model.shared} onShared={onShared} t={t} />
      <SportPositions positions={row.positions} positionName={positionName} ordinal={ordinal} colour={colour} tierLabel={tierLabel} playsLabel={plays} t={t} />
      <SportUses model={model.uses} label={data.label} icon={icon} t={t}
        renderState={(measure) => (
          <MeasureStateCell box={model.card.boxesByMeasure[measure]} label={data.label(measure)} onFill={onFill} onEditProfile={onEditProfile} t={t} />
        )} />
      {model.combineDay && (
        <SportCombineDay block={model.combineDay} combineDay={model.combineDayStatus} athleteId={athleteId} label={data.label} icon={icon} t={t} />
      )}
      <SportActions entry={entry} sportName={model.sportName} source={source} mode={mode} slots={slots} />
    </>
  );
}
