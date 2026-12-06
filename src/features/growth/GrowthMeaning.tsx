import { CardFrame } from '../../components/vh';
import type { GrowthData } from '../../domain/growthData';
import { pronounsFor } from '../../domain/pronouns';

import { type GrowthText, isThey } from './growthCopy';

export interface GrowthMeaningProps {
  data: GrowthData;
  text: GrowthText;
  /** The phone's short form: the paragraph only, ending "Projected values are estimates." */
  short?: boolean;
}

/** "What it means" (p08 Growth C): a number for the formulas, not a grade; then the three bullets (not on phones). */
export function GrowthMeaning({ data, text, short = false }: GrowthMeaningProps) {
  const p = pronounsFor(data.subject.gender);
  const name = data.subject.name ?? text('meaningNoName');
  const they = isThey(p);
  const body = short
    ? text(they ? 'meaningBodyShortThey' : 'meaningBodyShort', { name, subject: p.subject })
    : text(they ? 'meaningBodyThey' : 'meaningBody', { name, subject: p.subject });
  return (
    <CardFrame className="gr-means" component="section">
      <h2 className="gr-lab">{text('meaningTitle')}</h2>
      <p data-testid="growth-meaning"><b>{text('meaningLead')}</b> {body}</p>
      {!short && (
        <ul>
          <li><b>{text('meaningBmiLead')}</b> {text('meaningBmi')}</li>
          <li><b>{text('meaningProjectedLead')}</b> {text('meaningProjected')}</li>
          <li>{text('meaningDoctor', { possessive: p.possessive })}</li>
        </ul>
      )}
    </CardFrame>
  );
}
