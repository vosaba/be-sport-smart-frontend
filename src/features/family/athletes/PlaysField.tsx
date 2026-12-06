import Button from '@mui/material/Button';
import { type KeyboardEvent, useEffect, useId, useMemo, useRef, useState } from 'react';

import { SportPatch, VhIcon } from '../../../components/vh';
import type { Play } from '../../../domain/athlete';
import type { CatalogueSport, SportCatalogue } from '../../../domain/sports/catalogue';
import type { SportNames } from '../../../hooks/useSportName';
import type { Translate } from '../../scorecard/translate';

import { PLAYS_MAX } from './athleteFormSchema';

export interface PlaysFieldProps {
  value: Play[];
  onChange: (plays: Play[]) => void;
  /** B4's catalogue; null while it loads (Add a sport waits for it). */
  catalogue: SportCatalogue | null;
  names: Pick<SportNames, 'sportName' | 'positionName'>;
  /** A message per row (index), from the form's checks. */
  rowErrors?: Record<number, string | undefined>;
  t: Translate;
  /** The id of the field's label, for the group's name. */
  labelledBy?: string;
  describedBy?: string;
}

/** One option of the "Add a sport" list: a catalogue row, or (while searching) one of its positions. */
interface PickOption {
  id: string;
  sport: CatalogueSport;
  position: string | null;
  text: string;
  sub?: string;
}

const norm = (s: string) => s.toLocaleLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

/**
 * "Plays": the sports the athlete plays now, each with an optional position, stored as B4 catalogue keys
 * (`{ sport: 'volleyball', position: 'volleyball_setter' }`; position keys are computation names, never short forms).
 * Rows: the sport patch, the name, the position select (or "no positions in this sport"), Remove. "Add a sport" opens
 * a searchable list of the catalogue rows not added yet; Football, Softball and Stunt Cheer list their positions,
 * and a search also finds positions ("setter" → Setter, Volleyball). Five at most.
 */
export function PlaysField({ value, onChange, catalogue, names, rowErrors = {}, t, labelledBy, describedBy }: PlaysFieldProps) {
  const [picking, setPicking] = useState(false);
  const [query, setQuery] = useState('');
  const addRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const focusAfter = useRef<string | null>(null);
  const rowsRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const searchId = useId();
  const k = (key: string, options?: Record<string, unknown>) => t(`family.athletes.plays.${key}`, options);

  const full = value.length >= PLAYS_MAX;
  const sportsByKey = useMemo(() => new Map((catalogue?.sports ?? []).map((s) => [s.key, s])), [catalogue]);

  const options = useMemo<PickOption[]>(() => {
    if (!catalogue) return [];
    const added = new Set(value.map((p) => p.sport));
    const rows = catalogue.sports.filter((s) => !added.has(s.key))
      .map((sport) => ({ sport, name: names.sportName(sport.key) }))
      .sort((a, b) => a.name.localeCompare(b.name));
    const q = norm(query);
    const out: PickOption[] = [];
    for (const { sport, name } of rows) {
      const positions = sport.positions.map((p) => ({ key: p.key, name: names.positionName(p.key) }));
      // Groups without a computation of their own (Football, Softball, Stunt Cheer) are their positions: list them.
      const sub = sport.computation === null && positions.length > 0
        ? k('positionsOf', { list: positions.map((p) => p.name).join(', ') }) : undefined;
      if (!q || norm(name).includes(q)) out.push({ id: sport.key, sport, position: null, text: name, sub });
      if (q) {
        for (const p of positions) {
          if (norm(p.name).includes(q)) out.push({ id: `${sport.key}:${p.key}`, sport, position: p.key, text: k('positionOption', { position: p.name, sport: name }) });
        }
      }
    }
    return out;
  }, [catalogue, value, query, names]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (picking) searchRef.current?.focus();
  }, [picking]);

  // After a pick or a removal, focus goes to the new row's position select, or back to "Add a sport".
  useEffect(() => {
    const target = focusAfter.current;
    if (target === null) return;
    focusAfter.current = null;
    const el = target ? rowsRef.current?.querySelector<HTMLElement>(`[data-focus="${target}"]`) : null;
    (el ?? addRef.current)?.focus();
  });

  const closePicker = (refocus = true) => {
    setPicking(false);
    setQuery('');
    if (refocus) setTimeout(() => addRef.current?.focus(), 0);
  };

  const pick = (o: PickOption) => {
    if (full) return;
    onChange([...value, { sport: o.sport.key, position: o.position }]);
    focusAfter.current = o.sport.positions.length > 0 ? `pos-${o.sport.key}` : '';
    setPicking(false);
    setQuery('');
  };

  const remove = (index: number) => {
    onChange(value.filter((_, i) => i !== index));
    focusAfter.current = '';
  };

  const setPosition = (index: number, position: string) => {
    onChange(value.map((p, i) => (i === index ? { ...p, position: position || null } : p)));
  };

  const optionButtons = () => Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>('button') ?? []);

  const onSearchKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      // Closes the list only, not the dialog around it.
      e.preventDefault();
      e.stopPropagation();
      closePicker();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      optionButtons()[0]?.focus();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (options[0]) pick(options[0]);
    }
  };

  const onListKey = (e: KeyboardEvent<HTMLUListElement>) => {
    const buttons = optionButtons();
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closePicker();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      buttons[Math.min(at + 1, buttons.length - 1)]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (at <= 0) searchRef.current?.focus();
      else buttons[at - 1]?.focus();
    }
  };

  return (
    <div className="af-pl" role="group" aria-labelledby={labelledBy} aria-describedby={describedBy}>
      {value.length > 0 && (
        <div className="af-pl-rows" ref={rowsRef}>
          {value.map((p, index) => {
            const sport = sportsByKey.get(p.sport);
            const sportName = names.sportName(p.sport);
            const error = rowErrors[index];
            const positions = sport?.positions ?? [];
            return (
              <div key={p.sport} className={error ? 'af-pl-row af-pl-row--err' : 'af-pl-row'}>
                <SportPatch sport={p.sport} />
                <b className="af-pl-name">{sportName}</b>
                {positions.length > 0 ? (
                  <select className={p.position ? 'af-select' : 'af-select af-select--ph'} value={p.position ?? ''}
                    aria-label={k('positionLabel', { sport: sportName })} data-focus={`pos-${p.sport}`}
                    onChange={(e) => setPosition(index, e.target.value)}>
                    <option value="">{k('position')}</option>
                    {positions.map((pos) => <option key={pos.key} value={pos.key}>{names.positionName(pos.key)}</option>)}
                    {p.position && !positions.some((pos) => pos.key === p.position) && <option value={p.position}>{names.positionName(p.position)}</option>}
                  </select>
                ) : (
                  <span className="af-pl-none">{k('noPositions')}</span>
                )}
                <button type="button" className="af-iconbtn vh-hit" aria-label={k('remove', { sport: sportName })} onClick={() => remove(index)}>
                  <VhIcon name="close" />
                </button>
                {error && <span className="af-err af-pl-err" role="alert">{error}</span>}
              </div>
            );
          })}
        </div>
      )}

      {!picking && (
        <div className="af-pl-addrow">
          <button ref={addRef} type="button" className="af-pl-add" disabled={full || !catalogue}
            aria-describedby={full ? `${searchId}-max` : undefined} onClick={() => setPicking(true)}>
            <VhIcon name="plus" />{k('add')}
          </button>
          {full && <span id={`${searchId}-max`} className="af-pl-max">{k('max')}</span>}
          {!full && !catalogue && <span className="af-pl-max" role="status">{k('loading')}</span>}
        </div>
      )}

      {picking && (
        <div className="af-pick">
          <div className="af-pick-head">
            <VhIcon name="search" />
            <input ref={searchRef} id={searchId} className="af-input af-pick-search" type="search" value={query} autoComplete="off"
              placeholder={k('search')} aria-label={k('search')} aria-controls={listId}
              onChange={(e) => setQuery(e.target.value)} onKeyDown={onSearchKey} />
            <Button variant="text" size="small" onClick={() => closePicker()}>{k('closePicker')}</Button>
          </div>
          <ul ref={listRef} id={listId} className="af-pick-list" aria-label={k('pickerLabel', { total: catalogue?.total ?? '' })} onKeyDown={onListKey}>
            {options.map((o) => (
              <li key={o.id}>
                <button type="button" onClick={() => pick(o)}>
                  <SportPatch sport={o.sport.key} />
                  <span><b>{o.text}</b>{o.sub && <small>{o.sub}</small>}</span>
                </button>
              </li>
            ))}
          </ul>
          {options.length === 0 && <p className="af-pick-none" role="status">{k('none', { query: query.trim() })}</p>}
        </div>
      )}
    </div>
  );
}
