// What the form says when the server refuses a save or a delete (01-base B2 error codes; PlaysInvalid reasons per
// README decision 16). Pages read only the SaveError's kind, code and data (src/api/errors.ts), never HTTP details.
// Every message is i18n (family.athletes.server.*); the server's own English text is never shown, so the copy stays
// kind and translatable.
import type { SaveError } from '../../../domain/athlete';
import type { Translate } from '../../scorecard/translate';

export interface ErrorNames {
  sportName: (key: string) => string;
  positionName: (key: string) => string;
}

const text = (data: Record<string, unknown> | undefined, key: string): string | undefined => {
  const v = data?.[key];
  return typeof v === 'string' && v !== '' ? v : undefined;
};

/** The message for a failed CreateAthlete or UpdateAthlete. */
export function saveErrorMessage(error: SaveError, t: Translate, names: ErrorNames): string {
  const k = (key: string, options?: Record<string, unknown>) => t(`family.athletes.server.${key}`, options);
  const data = error.data;
  switch (error.code) {
    case 'AgeOutOfRange':
      return k('ageOutOfRange', { min: text(data, 'minAge') ?? '5', max: text(data, 'maxAge') ?? '18' });
    case 'BirthDateInFuture':
      return k('birthInFuture');
    case 'BirthDateInvalid':
      return k('birthInvalid', { min: text(data, 'minYear') ?? '', max: text(data, 'maxYear') ?? '' });
    case 'NameInvalid':
      return k('nameInvalid', { max: text(data, 'maxLength') ?? '40' });
    case 'GenderInvalid':
      return k('genderInvalid');
    case 'ColourInvalid':
      return k('colourInvalid');
    case 'PlaysInvalid': {
      const sport = text(data, 'sport');
      const position = text(data, 'position');
      if (text(data, 'reason') === 'UnknownSport' && sport) return k('unknownSport', { sport: names.sportName(sport) });
      if (text(data, 'reason') === 'UnknownPosition' && sport && position) {
        return k('unknownPosition', { sport: names.sportName(sport), position: names.positionName(position) });
      }
      return k('playsShape');
    }
    case 'ConsentRequired':
      return k('consentRequired');
    case 'AthleteLimitReached':
      return k('limit', { limit: text(data, 'limit') ?? '10' });
    case 'CatalogNotReady':
      return k('catalogNotReady');
    default:
      return kindMessage(error, t);
  }
}

/** The message for a failed DeleteAthlete (CombineDayOpen is handled by the delete section itself). */
export function deleteErrorMessage(error: SaveError, t: Translate): string {
  if (error.kind === 'server' || error.kind === 'invalid') return t('family.athletes.server.deleteFailed');
  return kindMessage(error, t);
}

function kindMessage(error: SaveError, t: Translate): string {
  switch (error.kind) {
    case 'offline': return t('family.athletes.server.offline');
    case 'unauthorized': return t('family.athletes.server.unauthorized');
    case 'notFound': return t('family.athletes.server.notFound');
    case 'rateLimited': return t('family.athletes.server.rateLimited');
    default: return t('family.athletes.server.other');
  }
}

/** The date of an open Combine Day request from a `CombineDayOpen` answer (`errorData.requestedOn`), if any. */
export function combineDayRequestedOn(error: SaveError): string | null {
  const v = text(error.data, 'requestedOn');
  return v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}
