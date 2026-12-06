// How to measure (G1-C5): the picture, steps, phone paragraph and video id for a measure. Pure, given two lookups:
// the static namespace (`scorecard.howTo.<measure>.*`: alt, steps, phone) and the runtime one (`measures.<name>.image`,
// `.description`, `.youtubeEmbdedId`, typo kept).
import { MEASURE } from './events';
import { HOW_TO } from './slipCopy';
import type { Translate } from './translate';

/** The brand illustrations (redesign/03-varsity-heritage/assets/illustrations/measure-*.svg, copied to public/). */
export const HOW_TO_ILLUSTRATIONS: Readonly<Record<string, string>> = {
  [MEASURE.height]: '/assets/vh/measure-height.svg',
  [MEASURE.longJump]: '/assets/vh/measure-long-jump.svg',
  [MEASURE.wingSpan]: '/assets/vh/measure-wingspan.svg',
};

/** The design's words for the measures it drew (static i18n `scorecard.howTo.<measure>.*`). */
export const HOW_TO_COPY: Readonly<Record<string, { alt?: string; steps?: readonly string[]; phone?: string }>> = {
  [MEASURE.height]: {
    alt: 'How to measure height: back to the wall, a book flat on the head, measure to the mark',
    steps: ['Shoes off. Heels, back and head touch the wall.', 'Rest a book flat on the head and mark the wall.', 'Measure from the floor to the mark.'],
    phone: 'Back to the wall, a book flat on the head, measure from the floor to the mark.',
  },
  // proposed: alt text for the two other illustrations (they have no steps yet; a copy task, not code)
  [MEASURE.longJump]: { alt: 'How to measure long jump: jump forward from a standing start with both feet, measure from the start line to the heels' },
  [MEASURE.wingSpan]: { alt: 'How to measure wing span: arms stretched out to the sides, measure from fingertip to fingertip' },
};

export interface HowTo {
  picture: { src: string; alt: string } | null;
  /** Numbered steps (desktop); empty when the measure has none yet. */
  steps: string[];
  /** The phone's one paragraph: the phone text, else the steps joined, else the runtime description. */
  paragraph: string | null;
  /** The runtime description, shown on the desktop when there are no steps. */
  description: string | null;
  /** The YouTube id; null hides the video link. */
  videoId: string | null;
}

/** Reads a key, or null when it is missing or blank. */
export type Lookup = (key: string) => string | null;

function staticList(lookup: (key: string) => unknown, key: string): string[] | null {
  const v = lookup(key);
  return Array.isArray(v) && v.every((s) => typeof s === 'string') ? v as string[] : null;
}

/**
 * Picture: the brand illustration for height, long jump and wing span (the design draws it, and its alt text describes
 * it), else the runtime picture `measures.<name>.image`, else none. Alt: static `scorecard.howTo.<measure>.alt`, else
 * "How to measure {Measure}".
 */
export function howToFor(
  measure: string,
  label: string,
  t: Translate,
  sources: { staticLookup: (key: string) => unknown; runtime: Lookup },
): HowTo {
  const copy = HOW_TO_COPY[measure] ?? {};
  const s = (key: string, fallback?: string) => {
    const v = sources.staticLookup(`scorecard.howTo.${measure}.${key}`);
    return typeof v === 'string' && v.trim() !== '' ? v : fallback ?? null;
  };
  const steps = staticList(sources.staticLookup, `scorecard.howTo.${measure}.steps`) ?? [...(copy.steps ?? [])];
  const description = sources.runtime(`measures.${measure}.description`);
  const illustration = HOW_TO_ILLUSTRATIONS[measure] ?? null;
  const src = illustration ?? sources.runtime(`measures.${measure}.image`);
  const alt = s('alt', copy.alt) ?? t('scorecard.howTo.pictureAlt', { defaultValue: HOW_TO.pictureAlt, measure: label.toLowerCase() });
  return {
    picture: src ? { src, alt } : null,
    steps,
    paragraph: s('phone', copy.phone) ?? (steps.length > 0 ? steps.join(' ') : description),
    description,
    videoId: sources.runtime(`measures.${measure}.youtubeEmbdedId`),
  };
}
