import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import { useEffect, useRef } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router-dom';

import { VhIcon } from '../../components/vh';
import { andList } from '../../domain/compareSentences';
import { routes } from '../../routes';
import { useCompareStore } from '../../stores/CompareStore';
import { sdText } from '../sport/sportDetailCopy';
import { useT } from '../sport/useSportDetail';
import type { StandingsData } from '../standings/useStandingsData';

import { cmpText, leadText, noneText, phoneLeadText } from './compareCopy';
import { TapeTable } from './TapeTable';
import { useCompareModel } from './useCompareModel';

import './compare.css';

export interface TaleOfTheTapeProps {
  data: StandingsData;
  /** Two or three valid sport slugs, in pick order. */
  slugs: string[];
  phone: boolean;
}

/**
 * The compare view (G2-C5; p07 B "Tale of the tape"), drawn by StandingsPage for `/standings?compare=a,b[,c]`: on desktop the
 * words on the left (title, lead, "What separates them", "The bars", two buttons) and the table on the right; on a phone
 * the back row, title, the table in three narrow columns, then the sentences in their short form and the two buttons.
 * "Back to standings" clears the picks; "Change sports" keeps them.
 */
export function TaleOfTheTape({ data, slugs, phone }: TaleOfTheTapeProps) {
  const t = useT();
  const navigate = useNavigate();
  const model = useCompareModel(data, slugs);
  const { label } = data;
  const { columns, tape, card } = model;
  const name = data.athlete?.name ?? null;
  const colour = data.athlete?.colour ?? null;
  const heading = useRef<HTMLHeadingElement>(null);
  const first = slugs[0];

  // A new tale starts at the top, with the focus on its title.
  useEffect(() => {
    window.scrollTo?.(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [first, phone]);

  const back = () => {
    useCompareStore.getState().clear();
    navigate(routes.standings, { replace: true });
  };
  const change = () => {
    // Picks stay; on a phone the list shows its ticks again.
    useCompareStore.getState().set(slugs);
    useCompareStore.getState().setPicking(true);
    navigate(routes.standings, { replace: true });
  };

  const sports = andList(columns.map((c) => c.name), t);
  const loading = tape === null;
  const items = phone ? model.shortSentences : model.sentences;

  const sentences = loading ? (
    <div className="tp-card tp-card--wait" role="status">
      <CircularProgress size={18} thickness={5} aria-hidden="true" />
      <p>{cmpText('loading', t)}</p>
    </div>
  ) : (
    <div className="tp-card">
      <h2>{cmpText('separates', t)}</h2>
      <ul>
        {items.map((item) => <li key={item.text}>{item.lead && <b>{item.lead}</b>}{item.rest}</li>)}
      </ul>
    </div>
  );
  const buttons = (
    <div className={phone ? 'tp-acts tp-acts--m' : 'tp-acts'}>
      <Button variant="outlined" size={phone ? 'small' : 'medium'} startIcon={<VhIcon name="arrow-left" />} onClick={back}>{cmpText('back', t)}</Button>
      <Button variant="text" size={phone ? 'small' : 'medium'} onClick={change}>{cmpText('change', t)}</Button>
    </div>
  );
  const table = (
    <>
      <TapeTable columns={columns} differ={tape?.differ ?? []} agree={tape?.agree ?? []} loading={loading} card={card} label={label}
        name={name} colour={colour} phone={phone} t={t} />
      {tape && tape.unused.length > 0 && (
        <p className="sd-fine">{noneText(columns.length, tape.unused.map((m) => label(m).toLocaleLowerCase()).join(', '), t)}</p>
      )}
      {model.unprofiled.length > 0 && <p className="sd-fine">{cmpText('unprofiled', t, { list: andList(model.unprofiled, t) })}</p>}
    </>
  );

  if (phone) {
    return (
      <div className="tp tp--m" data-testid="tale-of-the-tape">
        <RouterLink to={routes.standings} className="sd-back" onClick={(e) => { e.preventDefault(); back(); }}>
          <VhIcon name="chevron-left" />{sdText('back', t)}
        </RouterLink>
        <h1 ref={heading} tabIndex={-1} className="tp-h">{cmpText('title', t)}</h1>
        <p className="tp-sub">{phoneLeadText(columns.length, name, t)}</p>
        <div className="tp-t">{table}</div>
        {sentences}
        {buttons}
      </div>
    );
  }
  return (
    <div className="tp" data-testid="tale-of-the-tape">
      <div className="tp-why">
        <RouterLink to={routes.standings} className="tp-back" onClick={(e) => { e.preventDefault(); back(); }}>
          <VhIcon name="arrow-left" />{cmpText('back', t)}
        </RouterLink>
        <h1 ref={heading} tabIndex={-1} className="tp-h">{cmpText('title', t)}</h1>
        <p className="tp-lead">{leadText(sports, name, t)}</p>
        {sentences}
        {!loading && (
          <div className="tp-card">
            <h2>{cmpText('bars', t)}</h2>
            <p>{cmpText('barsText', t)}</p>
          </div>
        )}
        {buttons}
      </div>
      <div className="tp-card tp-t">{table}</div>
    </div>
  );
}
