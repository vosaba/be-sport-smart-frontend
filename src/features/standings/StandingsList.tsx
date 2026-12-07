import { Link } from 'react-router-dom';

import { athleteColourStyle } from '../../components/vh/athleteColour';
import { paths } from '../../routes';

import { GroupToggle, PlaysTag, TierChip } from './rowParts';
import { onRowClick, rowClass, type StandingsRowsProps } from './rows';
import { columnText, positionPlaceText, scoreText } from './standingsCopy';

/**
 * Phones (under 600 px; p05 A phones 1 and 2): an ordered list. Rank, name and "Plays", the recommendation and the
 * "{n} positions" toggle under the name, the score; groups open in place into "name / 1st of 6 positions / glyph chip /
 * score". A tap on a row opens /standings/<slug>.
 */
export function StandingsList(props: StandingsRowsProps) {
  const { rows, caption, name, colour, highlight, selectedSlug, onToggle, onOpen, replace, tierLabel, lead, sportHref = paths.standingsSport, t } = props;
  const col = columnText(t);
  return (
    <ol className="st-ml" aria-label={caption} style={colour ? athleteColourStyle(colour) : undefined}>
      {rows.map((view) => {
        const { row } = view;
        return (
          <li key={row.key} className={rowClass('st-mrow', view, selectedSlug, highlight)} data-slug={row.slug}>
            <div className="st-mrow__in" onClick={(e) => onRowClick(e, row.slug, onOpen)}>
              {lead && <span className="st-mrow__lead" data-row-ignore>{lead.cell(row)}</span>}
              <span className="st-mrow__rk"><span className="st-sr">{col.rank} </span>{row.rank ?? '—'}</span>
              <span className="st-mrow__nm">
                <span className="st-mrow__l1">
                  <Link className="st-nm" to={sportHref(row.slug)} replace={replace} aria-current={row.slug === selectedSlug ? 'true' : undefined}>
                    {view.name}
                  </Link>
                  {row.played && <PlaysTag colour={colour} t={t} />}
                </span>
                <span className="st-mrow__l2">
                  <TierChip tier={row.tier} label={tierLabel(row.tier)} name={name} t={t} />
                  {row.positions.length > 0 && <GroupToggle view={view} onToggle={onToggle} t={t} />}
                  {view.needs && <small className="st-needs">{view.needs}</small>}
                </span>
              </span>
              <span className="st-mrow__sc"><span className="st-sr">{col.score} </span>{scoreText(row.score)}</span>
            </div>
            {view.open && (
              <ul className="st-mpos">
                {view.positions.map((p) => (
                  <li key={p.position.key} className={highlight && p.position.played ? 'st-mpos__row st-mpos__row--hl' : 'st-mpos__row'}
                    onClick={(e) => onRowClick(e, row.slug, onOpen)} data-position={p.position.key}>
                    <span className="st-mpos__nm">
                      <span className="st-mpos__l1"><b>{p.name}</b>{p.position.played && <PlaysTag colour={colour} t={t} />}</span>
                      <small>{p.ordinal === null ? '—' : <><b>{p.ordinal}</b> {positionPlaceText(p.position.groupSize, t)}</>}</small>
                    </span>
                    <TierChip tier={p.position.tier} label={tierLabel(p.position.tier)} name={name} t={t} short />
                    <span className="st-mrow__sc"><span className="st-sr">{col.score} </span>{scoreText(p.position.score)}</span>
                  </li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ol>
  );
}
