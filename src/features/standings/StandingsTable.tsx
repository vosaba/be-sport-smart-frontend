import { Fragment } from 'react';
import { Link } from 'react-router-dom';

import { SportPatch, VhIcon } from '../../components/vh';
import { athleteColourStyle } from '../../components/vh/athleteColour';
import { paths } from '../../routes';

import { GroupToggle, PlaysTag, TierChip } from './rowParts';
import { onRowClick, rowClass, type StandingsPositionView, type StandingsRowsProps, type StandingsRowView } from './rows';
import { columnText, positionPlaceText, scoreText } from './standingsCopy';

export interface StandingsTableProps extends StandingsRowsProps {
  /** 600 to 899 px: no "What counts most" column, and the chip moves under the name (as on phones). */
  compact: boolean;
}

function Place({ view, t }: { view: StandingsPositionView; t: StandingsRowsProps['t'] }) {
  if (view.ordinal === null) return <>—</>;
  return <><b>{view.ordinal}</b> {positionPlaceText(view.position.groupSize, t)}</>;
}

/**
 * The ranked list as a table (600 px and wider; p05 A desktop 1): No. · Sport · What counts most · Recommendation ·
 * Score · Open, with group rows that open into their positions. The sport name is the row's link; a click anywhere on
 * the row does the same; the chevron is drawn only (not a second tab stop).
 */
export function StandingsTable(props: StandingsTableProps) {
  const { rows, caption, name, colour, highlight, selectedSlug, onToggle, onOpen, replace, tierLabel, lead, sportHref = paths.standingsSport, compact, t } = props;
  const col = columnText(t);
  const style = colour ? athleteColourStyle(colour) : undefined;

  const sportRow = (view: StandingsRowView) => {
    const { row } = view;
    const chip = <TierChip tier={row.tier} label={tierLabel(row.tier)} name={name} t={t} />;
    const group = row.positions.length > 0 ? <GroupToggle view={view} onToggle={onToggle} t={t} /> : null;
    return (
      <tr className={rowClass('st-row', view, selectedSlug, highlight)} onClick={(e) => onRowClick(e, row.slug, onOpen)} data-slug={row.slug}>
        {lead && <td className="st-c-lead" data-row-ignore>{lead.cell(row)}</td>}
        <td className="st-c-rk">{row.rank ?? '—'}</td>
        <td className="st-c-sp">
          <div className="st-sp">
            <SportPatch sport={row.key} />
            <div className="st-sp__txt">
              <span className="st-sp__l1">
                <Link className="st-nm" to={sportHref(row.slug)} replace={replace} aria-current={row.slug === selectedSlug ? 'true' : undefined}>
                  {view.name}
                </Link>
                {row.played && <PlaysTag colour={colour} t={t} />}
                {!compact && group}
              </span>
              {compact && (
                <span className="st-sp__l2">
                  {chip}
                  {group}
                  {view.needs && <small className="st-needs">{view.needs}</small>}
                </span>
              )}
            </div>
          </div>
        </td>
        {!compact && <td className="st-c-im">{view.countsMost}</td>}
        {!compact && <td className="st-c-ch">{chip}</td>}
        <td className="st-c-sc">{scoreText(row.score)}</td>
        <td className="st-c-go" aria-hidden="true"><VhIcon name="chevron-right" /></td>
      </tr>
    );
  };

  const positionRow = (view: StandingsRowView, p: StandingsPositionView) => {
    const chip = <TierChip tier={p.position.tier} label={tierLabel(p.position.tier)} name={name} t={t} short={compact} />;
    const cls = ['st-pos', highlight && p.position.played && 'st-pos--hl'].filter(Boolean).join(' ');
    return (
      <tr key={p.position.key} className={cls} onClick={(e) => onRowClick(e, view.row.slug, onOpen)} data-position={p.position.key}>
        {lead && <td className="st-c-lead" />}
        <td className="st-c-rk" />
        <td className="st-c-sp">
          <div className="st-pos__in">
            <span className="st-twig" aria-hidden="true" />
            <span className="st-pos__txt">
              <span className="st-pos__nm">{p.name}</span>
              {p.position.played && <PlaysTag colour={colour} t={t} />}
              {compact && <small className="st-pos__ord"><Place view={p} t={t} /></small>}
            </span>
            {compact && chip}
          </div>
        </td>
        {!compact && <td className="st-c-im st-ord"><Place view={p} t={t} /></td>}
        {!compact && <td className="st-c-ch">{chip}</td>}
        <td className="st-c-sc">{scoreText(p.position.score)}</td>
        <td className="st-c-go" />
      </tr>
    );
  };

  return (
    <div className="st-box">
      <table className={compact ? 'st-table st-table--compact' : 'st-table'} style={style}>
        <caption className="st-sr">{caption}</caption>
        <thead>
          <tr>
            {lead && <th scope="col" className="st-c-lead"><span className="st-sr">{lead.header}</span></th>}
            <th scope="col" className="st-c-rk">{col.rank}</th>
            <th scope="col">{col.sport}</th>
            {!compact && <th scope="col">{col.countsMost}</th>}
            {!compact && <th scope="col">{col.recommendation}</th>}
            <th scope="col" className="st-c-sc">{col.score}</th>
            <th scope="col" className="st-c-go"><span className="st-sr">{col.open}</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((view) => (
            <Fragment key={view.row.key}>
              {sportRow(view)}
              {view.open && view.positions.map((p) => positionRow(view, p))}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
