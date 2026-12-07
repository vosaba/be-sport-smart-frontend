// The guest card's import (G6-C4), path by path, with the app's pieces replaced by fakes: G4's openAdd, the signed-in save,
// the dialogs. Only the made-up child "Mia" is used.
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Athlete, StampInput } from '../../../domain/athlete';
import type { GuestCard } from '../../../stores/GuestCardStore';
import { DESIGN_MEASURES } from '../../scorecard/__fixtures__/designStates';
import { destinationFor, type ImportDeps, importGuestCard, prefillFor, stampsFor } from '../guestImport';
import type { ImportContext } from '../importContext';

const card = (over: Partial<GuestCard> = {}): GuestCard => ({
  version: 1, name: 'Mia', birthYear: 2015, birthMonth: 3, gender: 'Female',
  values: {
    height: { value: '148', measuredOn: '2026-12-01' },
    weight: { value: '38', measuredOn: '2026-12-02' },
    wing_span: { notation: 'NotSure', measuredOn: '2026-12-03' },
    long_jump: { value: '162', measuredOn: '2026-12-04' },
  },
  welcomeSeen: true, importedAthleteId: null, createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-04T10:00:00Z', ...over,
});

const athlete = (id: string, name = 'Mia'): Athlete => ({ id, name } as Athlete);
const none: ImportContext = { next: null, intent: null };

function fakeDeps(over: Partial<ImportDeps> & { current?: GuestCard; list?: Athlete[] } = {}) {
  const { current = card(), list = [], ...rest } = over;
  const log: string[] = [];
  const state = { card: current, list: [...list] };
  const deps: ImportDeps = {
    readCard: () => state.card,
    athletes: () => state.list,
    measures: async () => DESIGN_MEASURES,
    boxLabels: (c) => Object.keys(c.values).map((k) => k.toUpperCase()),
    showFirstAthletePage: vi.fn(async () => { log.push('first-page'); }),
    openAdd: vi.fn(async () => { const a = athlete('new-id'); state.list.push(a); log.push('openAdd'); return a; }),
    askExisting: vi.fn(async () => 'save' as const),
    askLimit: vi.fn(async () => 'keep' as const),
    setImportedAthleteId: vi.fn((id) => { state.card = { ...state.card, importedAthleteId: id }; }),
    select: vi.fn(() => { log.push('select'); }),
    saveValues: vi.fn(async () => { log.push('save'); }),
    clearCard: vi.fn(() => { log.push('clear'); }),
    saved: vi.fn(() => { log.push('toast'); }),
    go: vi.fn((p: string) => { log.push(`go ${p}`); }),
    addAnother: vi.fn(() => { log.push('addAnother'); }),
    ...rest,
  };
  return { deps, log, state };
}

beforeEach(() => vi.clearAllMocks());

describe('the stamps of a card', () => {
  it('sends home boxes with their own dates and notations; never age, gender or a facility measure', () => {
    const stamps = stampsFor(card({
      values: {
        height: { value: '148', measuredOn: '2026-12-01' }, wing_span: { notation: 'DidntTest', measuredOn: '2026-12-03' },
        age: { value: '11', measuredOn: '2026-12-01' }, gender: { value: 'Female', measuredOn: '2026-12-01' },
        shuttle_run: { value: '9.1', measuredOn: '2026-12-01' }, blank: { measuredOn: '2026-12-01' },
      },
    }), DESIGN_MEASURES);
    expect(stamps).toEqual<StampInput[]>([
      { measure: 'height', value: '148', measuredOn: '2026-12-01' },
      { measure: 'wing_span', notation: 'DidntTest', measuredOn: '2026-12-03' },
    ]);
  });

  it('without a measure list, the three facility names are still left out', () => {
    const stamps = stampsFor(card({ values: { kick: { value: '20', measuredOn: '2026-12-01' }, height: { value: '148', measuredOn: '2026-12-01' } } }), []);
    expect(stamps.map((s) => s.measure)).toEqual(['height']);
  });

  it('prefills the form with the card\'s answers only', () => {
    expect(prefillFor(card())).toEqual({ name: 'Mia', birthMonth: 3, birthYear: 2015, gender: 'Female' });
    expect(prefillFor(card({ name: null, birthMonth: null, birthYear: null, gender: null }))).toEqual({});
  });
});

describe('where the parent goes after the card is saved', () => {
  it('next by default the scorecard; the intent decides otherwise; an unsafe next is ignored', () => {
    expect(destinationFor(none, 'a1')).toBe('/scorecard');
    expect(destinationFor({ next: '/standings', intent: null }, 'a1')).toBe('/standings');
    expect(destinationFor({ next: '//evil.example', intent: null }, 'a1')).toBe('/scorecard');
    expect(destinationFor({ next: '/combine-day', intent: 'combine-day' }, 'a1')).toBe('/combine-day?a=a1');
    expect(destinationFor({ next: '/family', intent: 'add-athlete' }, 'a1')).toBe('/family');
    expect(destinationFor({ next: '/growth', intent: 'growth' }, 'a1')).toBe('/growth');
  });
});

describe('path 1: no athlete yet', () => {
  it('opens the first-athlete page, then openAdd with the card\'s values and navigate:false, then saves and clears in that order', async () => {
    const { deps, log } = fakeDeps();
    expect(await importGuestCard(none, deps)).toBe('saved');
    expect(deps.openAdd).toHaveBeenCalledTimes(1);
    expect(deps.openAdd).toHaveBeenCalledWith({ name: 'Mia', birthMonth: 3, birthYear: 2015, gender: 'Female' }, { navigate: false });
    expect(deps.askExisting).not.toHaveBeenCalled();
    expect(deps.setImportedAthleteId).toHaveBeenCalledWith('new-id');
    expect(deps.saveValues).toHaveBeenCalledWith('new-id', [
      { measure: 'height', value: '148', measuredOn: '2026-12-01' },
      { measure: 'weight', value: '38', measuredOn: '2026-12-02' },
      { measure: 'wing_span', notation: 'NotSure', measuredOn: '2026-12-03' },
      { measure: 'long_jump', value: '162', measuredOn: '2026-12-04' },
    ]);
    // The card is cleared only after the values are saved; the parent goes on last.
    expect(log).toEqual(['first-page', 'openAdd', 'select', 'save', 'clear', 'toast', 'go /scorecard']);
  });

  it('intent=combine-day ends on /combine-day?a=<id>', async () => {
    const { deps } = fakeDeps();
    await importGuestCard({ next: '/combine-day', intent: 'combine-day' }, deps);
    expect(deps.go).toHaveBeenCalledWith('/combine-day?a=new-id');
    expect(deps.addAnother).not.toHaveBeenCalled();
  });

  it('intent=add-athlete goes to Family and opens Add athlete for the second child', async () => {
    const { deps, log } = fakeDeps();
    await importGuestCard({ next: '/family', intent: 'add-athlete' }, deps);
    expect(log.slice(-2)).toEqual(['go /family', 'addAnother']);
  });

  it('a cancelled form keeps the card and creates nothing', async () => {
    const { deps, state } = fakeDeps({ openAdd: vi.fn(async () => null) });
    expect(await importGuestCard(none, deps)).toBe('cancelled');
    expect(deps.saveValues).not.toHaveBeenCalled();
    expect(deps.clearCard).not.toHaveBeenCalled();
    expect(state.card.importedAthleteId).toBeNull();
  });

  it('a card with nothing on it is not an import', async () => {
    const { deps } = fakeDeps({ current: card({ name: null, birthYear: null, birthMonth: null, gender: null, values: {} }) });
    expect(await importGuestCard(none, deps)).toBe('none');
    expect(deps.openAdd).not.toHaveBeenCalled();
  });

  it('a card without values still becomes an athlete: nothing is sent', async () => {
    const { deps } = fakeDeps({ current: card({ values: {} }) });
    expect(await importGuestCard(none, deps)).toBe('saved');
    expect(deps.saveValues).not.toHaveBeenCalled();
    expect(deps.clearCard).toHaveBeenCalled();
  });
});

describe('path 4: a failure, then Retry', () => {
  it('keeps the card; the retry uses importedAthleteId, so openAdd (CreateAthlete) runs exactly once', async () => {
    const saveValues = vi.fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue(undefined);
    const { deps, state } = fakeDeps({ saveValues });
    expect(await importGuestCard(none, deps)).toBe('failed');
    expect(deps.clearCard).not.toHaveBeenCalled();
    expect(state.card.importedAthleteId).toBe('new-id');

    expect(await importGuestCard(none, deps)).toBe('saved');
    expect(deps.openAdd).toHaveBeenCalledTimes(1);
    expect(deps.askExisting).not.toHaveBeenCalled();
    expect(saveValues).toHaveBeenCalledTimes(2);
    expect(deps.clearCard).toHaveBeenCalledTimes(1);
  });

  it('an imported athlete that has since been deleted is forgotten: the card is offered again', async () => {
    const { deps, state } = fakeDeps({ current: card({ importedAthleteId: 'gone' }) });
    expect(await importGuestCard(none, deps)).toBe('saved');
    expect(deps.openAdd).toHaveBeenCalledTimes(1);
    expect(deps.setImportedAthleteId).toHaveBeenCalledWith(null);
    expect(state.card.importedAthleteId).toBe('new-id');
  });
});

describe('path 2: the account already has athletes', () => {
  const two = [athlete('a1', 'Leo'), athlete('a2', 'Ava')];

  it('asks first; "Save as new athlete" opens the add dialog with the card, without the first-athlete page', async () => {
    const { deps } = fakeDeps({ list: two });
    expect(await importGuestCard(none, deps)).toBe('saved');
    expect(deps.askExisting).toHaveBeenCalledWith({ name: 'Mia', gender: 'Female', boxes: ['HEIGHT', 'WEIGHT', 'WING_SPAN', 'LONG_JUMP'] });
    expect(deps.showFirstAthletePage).not.toHaveBeenCalled();
    expect(deps.openAdd).toHaveBeenCalledWith(expect.objectContaining({ name: 'Mia' }), { navigate: false });
  });

  it('"Discard card" clears it and creates nothing', async () => {
    const { deps } = fakeDeps({ list: two, askExisting: vi.fn(async () => 'discard' as const) });
    expect(await importGuestCard(none, deps)).toBe('discarded');
    expect(deps.clearCard).toHaveBeenCalledTimes(1);
    expect(deps.openAdd).not.toHaveBeenCalled();
  });

  it('"Decide later" keeps the card and creates nothing', async () => {
    const { deps } = fakeDeps({ list: two, askExisting: vi.fn(async () => 'later' as const) });
    expect(await importGuestCard(none, deps)).toBe('later');
    expect(deps.clearCard).not.toHaveBeenCalled();
    expect(deps.openAdd).not.toHaveBeenCalled();
  });

  it('a cancelled add dialog keeps the card', async () => {
    const { deps } = fakeDeps({ list: two, openAdd: vi.fn(async () => null) });
    expect(await importGuestCard(none, deps)).toBe('cancelled');
    expect(deps.clearCard).not.toHaveBeenCalled();
  });
});

describe('the 10-athlete limit', () => {
  const ten = Array.from({ length: 10 }, (_, i) => athlete(`a${i}`, `Kid${i}`));

  it('says so and never opens the form; "Keep for later" keeps the card', async () => {
    const { deps } = fakeDeps({ list: ten });
    expect(await importGuestCard(none, deps)).toBe('later');
    expect(deps.askLimit).toHaveBeenCalledWith(expect.objectContaining({ name: 'Mia' }), 10);
    expect(deps.askExisting).not.toHaveBeenCalled();
    expect(deps.openAdd).not.toHaveBeenCalled();
    expect(deps.clearCard).not.toHaveBeenCalled();
  });

  it('"Discard card" clears it', async () => {
    const { deps } = fakeDeps({ list: ten, askLimit: vi.fn(async () => 'discard' as const) });
    expect(await importGuestCard(none, deps)).toBe('discarded');
    expect(deps.clearCard).toHaveBeenCalledTimes(1);
  });
});
