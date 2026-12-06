// The scorecard's public surface for other features and groups. G1-C2: model, events, checks, copy helpers.
// G1-C4: the page and its copy. G1-C5: openEntrySlip (the cross-group contract), the slip's host and the save path.
export { buildScorecard, isBoxDone, playedSportKeys, scoreboardTiles, topMoversOf, TOP_MOVERS_COUNT, TOP_SPORTS_COUNT } from './model';
export type { BoxDisplay, BoxState, EventCount, PendingValue, ScoreBox, ScoreboardModel, ScorecardEvent, ScorecardInput, ScorecardModel, SportTile } from './model';
export { EVENT_LETTERS, EVENT_MEASURES, eventName, eventNameKey, eventOf, groupByEvent, MEASURE } from './events';
export type { EventLetter } from './events';
export { combineDayPhase, isCoachValue, isWaitingPhase, WAITING_PHASES } from './combineDayPhase';
export type { CombineDayPhase, CombineDayPhaseInfo } from './combineDayPhase';
export { AGE_TABLE, ageRow, checkRightChild, RIGHT_CHILD_PRIORITY, rightChildText } from './rightChild';
export type { RightChildFlag, RightChildInput, RightChildKind } from './rightChild';
export { boxValueText, eventCountText, optionKey } from './copy';
export type { Translate } from './translate';
export { topSports } from './ranking';
export { boxAria } from './boxCopy';
export { combineDayBoxAria, combineDayBoxText, combineDayFoot, combineDayPhoneLine, facilitySlipCopy } from './combineDayCopy';
export { closeEntrySlip, openEntrySlip, useEntrySlipStore } from './entrySlipStore';
export type { EntrySlipRequest, EntrySlipResult, OpenSlip, SaveBarState } from './entrySlipStore';
export { EntrySlipHost } from './EntrySlipHost';
export { useStampSave } from './useStampSave';
export { ScorecardCard } from './ScorecardCard';
export { ScorecardPage, ScorecardView } from './ScorecardPage';
export { ScoreSheet } from './ScoreSheet';
