import Card from '@mui/material/Card';
import type { ElementType, ReactNode } from 'react';

import type { AthleteColour } from '../../theme/vh/tokens';

import { athleteColourStyle } from './athleteColour';

import './vh.css';

export interface CardFrameProps {
  title?: ReactNode;
  /** Heading level of the title. */
  titleAs?: ElementType;
  /** Right side of the header (a link, a button). */
  actions?: ReactNode;
  /** An athlete's card: their colour as a line along the top. */
  accent?: AthleteColour;
  /** No body padding (lists, tables). */
  flush?: boolean;
  children?: ReactNode;
  className?: string;
  component?: ElementType;
  id?: string;
}

/** The card frame (.card): an MUI Card restyled by the theme, with an optional header rule and athlete line. */
export function CardFrame({ title, titleAs: Title = 'h3', actions, accent, flush = false, children, className, component = 'section', id }: CardFrameProps) {
  return (
    <Card className={className ? `vh-card ${className}` : 'vh-card'} component={component} id={id}>
      {accent && <div className="vh-card__kline" style={athleteColourStyle(accent)} aria-hidden="true" />}
      {(title || actions) && (
        <div className="vh-card__head">
          {title && <Title className="vh-card__title">{title}</Title>}
          {actions}
        </div>
      )}
      <div className={flush ? 'vh-card__body vh-card__body--flush' : 'vh-card__body'}>{children}</div>
    </Card>
  );
}
