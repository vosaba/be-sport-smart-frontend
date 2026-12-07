import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { RankChip, SharpnessRuler, SportPatch, Tag, VhIcon } from '../../components/vh';
import { rankTierText } from '../../components/vh/strings';
import { paths, routes } from '../../routes';
import type { AthleteColour } from '../../theme/vh/tokens';

import { type BoardState, boardEmptyText, scorecardTitle, scoreText, sharpnessAria, sharpnessLegend, splitTiles } from './boardCopy';
import { type ScorecardModel, type SportTile, TOP_SPORTS_COUNT } from './model';
import type { Translate } from './translate';

/**
 * The shared page's variant of the band (G6-C6, p11 B): the title and sentence are the page's own, the avatar leads, the
 * tiles open the public sport page instead of the athlete's standings, and "All" becomes "6 to 10 below".
 */
export interface SharedBoard {
  title: string;
  sub: string;
  avatar: ReactNode;
  /** Where a tile goes (`/sports/:slug`: no child in the address). */
  sportHref: (slug: string) => string;
  /** The last card: "6 to 10" "below"; null hides it. */
  rest: { label: string; hint: string; onClick: () => void } | null;
  /** The band's words when it has no tiles. */
  emptyText: string;
}

export interface ScoreboardProps {
  model: ScorecardModel;
  name: string | null;
  colour: AthleteColour | null;
  t: Translate;
  sportName: (key: string) => string;
  board: BoardState;
  /** "Try again" when the standings could not be worked out. */
  onRetry?: () => void;
  /** A guest's "Add another child" link after the sentence under the title (G6-C3); the page decides what it opens. */
  onAddChild?: () => void;
  /** The shared page's variant (G6-C6). */
  shared?: SharedBoard;
}

/** "Add another child": a guest needs a free account for a second child (G6-C4's prompt). */
export function AddChildButton({ t, onClick }: { t: Translate; onClick: () => void }) {
  return (
    <button type="button" className="sc-addchild" onClick={onClick}>
      <VhIcon name="plus" />{t('guest.scorecard.addAnother')}
    </button>
  );
}

function Tile({ tile, first, name, colour, sportName, t, href }: { tile: SportTile; first: boolean; name: string; colour: AthleteColour | null; sportName: string; t: Translate; href: string }) {
  const tier = rankTierText[tile.tier];
  const plays = t('scorecard.board.plays', { defaultValue: 'Plays' });
  const aria = t('scorecard.board.tileAria', {
    defaultValue: 'No. {{rank}}, {{sport}}{{plays}}. {{tier}}. Score {{score}}', rank: tile.rank, sport: sportName,
    plays: tile.plays ? `, ${t('scorecard.board.playsAria', { defaultValue: '{{name}} plays it', name })}` : '', tier, score: scoreText(tile.score),
  });
  return (
    <li>
      <Link className={first ? 'sc-tile sc-tile--one' : 'sc-tile'} to={href} aria-label={aria}>
        <span className="sc-tile__rk" aria-hidden="true">{tile.rank}</span>
        <SportPatch sport={tile.key} size={first ? 'lg' : 'md'} />
        <span className="sc-tile__nm" aria-hidden="true">
          <b>{sportName}</b>
          {tile.plays && <Tag variant="plays" colour={colour ?? undefined}>{plays}</Tag>}
        </span>
        <span className="sc-tile__ln" aria-hidden="true">
          <RankChip tier={tile.tier} label={tier} />
          <span className="sc-tile__sc">{scoreText(tile.score)}</span>
        </span>
      </Link>
    </li>
  );
}

/**
 * Desktop: the navy scoreboard band over the card. Title, sharpness ruler, "Standings · top 5 of {total}" and the
 * first 5 tiles of B4's topSports(rows, 5) (a tie past No. 5 goes to "All" as "+n tied"), each linking to /standings/{slug},
 * and "All {total} sports".
 */
export function Scoreboard({ model, name, colour, t, sportName, board, onRetry, onAddChild, shared }: ScoreboardProps) {
  const { total } = model.board;
  // A tie at No. 5 gives more than 5 tiles; the band keeps 5 and says how many tied sports are in "All".
  const { shown: tiles, extra } = splitTiles(model.board.tiles, TOP_SPORTS_COUNT);
  const sharpness = model.sharpness;
  const rulerLabel = t('scorecard.board.sharpness', { defaultValue: 'Ranking sharpness' });
  const label = total === null
    ? t('scorecard.board.labelNoTotal', { defaultValue: 'Standings · top 5' })
    : t('scorecard.board.label', { defaultValue: 'Standings · top 5 of {{total}}', total });
  const note = model.anyCoachValue
    ? t('scorecard.board.noteCoach', { defaultValue: 'Sharpened by the timed events from Combine Day.' })
    : t('scorecard.board.noteHome', { defaultValue: 'Built from home boxes so far. The timed events at Combine Day will sharpen it.' });
  const who = name ?? t('scorecard.board.you', { defaultValue: 'you' });

  return (
    <section className="sc-band">
      <div className="sc-band__top">
        {shared ? (
          <div className="sc-band__who">
            {shared.avatar}
            <div>
              <h1>{shared.title}</h1>
              <p>{shared.sub}</p>
            </div>
          </div>
        ) : (
          <div>
            <h1>{scorecardTitle(name, t)}</h1>
            <p>
              {t('scorecard.page.sub', { defaultValue: 'Fill any box, in any order. The scoreboard above the card moves with every stamp.' })}
              {onAddChild && <> <AddChildButton t={t} onClick={onAddChild} /></>}
            </p>
          </div>
        )}
        <div className="sc-band__sharp">
          {sharpness === null ? <span className="sc-skel sc-skel--ruler" aria-hidden="true" /> : (
            <SharpnessRuler value={sharpness} inverse homeMax={model.homeMax} label={rulerLabel} legend={sharpnessLegend(model.homeMax, t)}
              ariaLabel={sharpnessAria(rulerLabel, sharpness, model.homeMax, t)} />
          )}
        </div>
      </div>
      <div className="sc-band__lab"><b>{label}</b><span>{note}</span></div>
      <div className="sc-band__row">
        {board === 'ranked' && tiles.length > 0 ? (
          <ol className="sc-tiles" aria-label={t('scorecard.board.listName', { defaultValue: 'Sports ranked for {{name}}. A lower score is a closer match.', name: who })}>
            {tiles.map((tile, i) => (
              <Tile key={tile.key} tile={tile} first={i === 0} name={who} colour={colour} sportName={sportName(tile.key)} t={t}
                href={shared ? shared.sportHref(tile.slug) : paths.standingsSport(tile.slug)} />
            ))}
          </ol>
        ) : (
          <p className="sc-band__empty" role={board === 'failed' ? 'alert' : undefined}>
            <VhIcon name={board === 'failed' ? 'offline' : 'info'} />
            <span>{shared ? shared.emptyText : boardEmptyText(board, name, t)}</span>
            {board === 'failed' && onRetry && (
              <button type="button" className="sc-band__retry" onClick={onRetry}>{t('scorecard.board.retry', { defaultValue: 'Try again' })}</button>
            )}
          </p>
        )}
        {shared ? shared.rest && (
          <button type="button" className="sc-all" onClick={shared.rest.onClick}>
            <b>{shared.rest.label}</b>
            <span>{shared.rest.hint}<VhIcon name="arrow-down" /></span>
          </button>
        ) : (
        <Link className="sc-all" to={routes.standings}>
          <b>{total === null ? t('scorecard.board.allNoTotal', { defaultValue: 'All' }) : t('scorecard.board.all', { defaultValue: 'All {{total}}', total })}</b>
          <span>{t('scorecard.board.sports', { defaultValue: 'sports' })}<VhIcon name="arrow-right" /></span>
          {board === 'ranked' && extra > 0 && (
            <small className="sc-all__tied">{t('scorecard.board.tied', { defaultValue: '+{{count}} tied', count: extra })}</small>
          )}
        </Link>
        )}
      </div>
    </section>
  );
}
