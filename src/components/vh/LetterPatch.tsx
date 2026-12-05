import { patchStateText } from './strings';

import './vh.css';

export type PatchLetter = 'S' | 'M' | 'A' | 'R' | 'T';

/**
 * earned: every box of the event is filled. inProgress: some are. notStarted: none yet. requested: waiting for
 * Combine Day (the T patch). "At a facility" is a box state, not a patch state.
 */
export type PatchState = 'earned' | 'inProgress' | 'notStarted' | 'requested';

export type PatchSize = 'sm' | 'md' | 'lg';

const stateClass: Record<PatchState, string> = {
  earned: 'vh-lp--earned',
  inProgress: 'vh-lp--part',
  notStarted: 'vh-lp--todo',
  requested: 'vh-lp--req',
};

export interface LetterPatchProps {
  letter: PatchLetter | string;
  state: PatchState;
  size?: PatchSize;
  /** Words for the state (translations). */
  stateText?: Partial<Record<PatchState, string>>;
  className?: string;
}

export function LetterPatch({ letter, state, size = 'md', stateText, className }: LetterPatchProps) {
  const words = stateText?.[state] ?? patchStateText[state];
  const cls = ['vh-lp', stateClass[state], `vh-lp--${size}`, className].filter(Boolean).join(' ');
  return (
    <span className={cls} role="img" aria-label={`Letter patch ${letter}, ${words}`}>
      {letter}
    </span>
  );
}

const LETTERS: PatchLetter[] = ['S', 'M', 'A', 'R', 'T'];

export interface LetterPatchesProps {
  /** State per letter; a letter left out is not started. */
  states: Partial<Record<PatchLetter, PatchState>>;
  size?: PatchSize;
  label?: string;
  stateText?: Partial<Record<PatchState, string>>;
  className?: string;
}

/** The five event patches, S M A R T, in order. */
export function LetterPatches({ states, size = 'md', label = 'Letter patches', stateText, className }: LetterPatchesProps) {
  return (
    <div className={['vh-patches', `vh-patches--${size}`, className].filter(Boolean).join(' ')} role="group" aria-label={label}>
      {LETTERS.map((l) => (
        <LetterPatch key={l} letter={l} state={states[l] ?? 'notStarted'} size={size} stateText={stateText} />
      ))}
    </div>
  );
}
