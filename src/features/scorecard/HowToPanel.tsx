import { VhIcon } from '../../components/vh';

import type { HowTo } from './howTo';
import { slipText } from './slipCopy';
import type { SlipLayout } from './SlipFrame';
import type { Translate } from './translate';

export interface HowToPanelProps {
  howTo: HowTo;
  layout: SlipLayout;
  /** Opens the how-to dialog: with the player at once ("Watch the how-to video"), or with the steps first. */
  onOpen: (playNow: boolean) => void;
  t: Translate;
}

/**
 * The slip's how-to panel: the picture, then the numbered steps (desktop; the runtime description when a measure has
 * no steps yet), or on the phone one paragraph and "Steps and video".
 */
export function HowToPanel({ howTo, layout, onOpen, t }: HowToPanelProps) {
  const { picture, steps, paragraph, description, videoId } = howTo;
  const pic = picture && <img src={picture.src} alt={picture.alt} />;
  const cls = picture ? 'es-how' : 'es-how es-how--nopic';

  if (layout === 'phone') {
    if (!pic && !paragraph) return null;
    const more = videoId || steps.length > 0;
    return (
      <div className={cls}>
        {pic}
        <div>
          {paragraph && <p>{paragraph}</p>}
          {more && (
            <button type="button" className="es-link vh-hit" onClick={() => onOpen(false)}>
              <VhIcon name="video" />{slipText(videoId ? 'stepsAndVideo' : 'stepsOnly', t)}
            </button>
          )}
        </div>
      </div>
    );
  }

  const text = steps.length > 0
    ? <ol>{steps.map((s, i) => <li key={s}><b aria-hidden="true">{i + 1}</b><span>{s}</span></li>)}</ol>
    : description && <p>{description}</p>;
  if (!pic && !text) return null;
  return <div className={cls}>{pic}{text}</div>;
}
