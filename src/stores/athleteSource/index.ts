// The current-athlete contract (01-base B3b item 5). Pages import from here.
export { AthleteSourceProvider } from './AthleteSourceProvider';
export { useInjectedAthleteSource } from './context';
export { GUEST_CARD_NOT_READY } from './guestSource';
export { useCurrentAthlete } from './useCurrentAthlete';
export { type FamilyResults, useFamilyResults } from './useFamilyResults';
export { readOnlySave } from './readOnly';
export type {
  AthleteResults, AthleteSource, AthleteSourceKind, AthleteView, HistoryRow, LastSwitch, LatestValue, SaveError,
  SaveErrorKind, SaveOutcome, SourceStatus, StampInput, SwitchSource,
} from '../../domain/athlete';
