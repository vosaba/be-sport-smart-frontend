// The scorecard's public surface for other features and groups. G1-C2: model, events, checks, copy helpers.
// G1-C5 adds openEntrySlip here.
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
