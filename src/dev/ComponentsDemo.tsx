// Development-only: every Varsity Heritage core component in every state (/dev/components). MainLayout loads this
// file only when import.meta.env.DEV is true, so production builds leave it out.
import Button from '@mui/material/Button';
import { useState } from 'react';

import {
  AthleteAvatar, AthleteAvatarButton, AthleteDot, AthleteTab, AthleteTabRow, Badge, type BadgeKind, BottomSheet,
  BottomSheetPanel, CardFrame, CheckMark, EmptyState, FilterChip, LetterPatch, LetterPatches, LockMark, type PatchState,
  Pips, RankChip, SegmentedControl, SharpnessRuler, SportPatch, sportMonogram, Stamp, Switch, Tag, ToastCard, VhIcon,
} from '../components/vh';
import { vhIconNames } from '../components/vh/icons/iconData';
import { pronounsFor } from '../domain/pronouns';
import { contrastRatio } from '../theme/vh/contrast';
import { athleteColourLabels, athleteColourNames, athleteColours, type RankTier } from '../theme/vh/tokens';
import { VhThemeProvider } from '../theme/vh/VhThemeProvider';

import './demo.css';

const states: PatchState[] = ['earned', 'inProgress', 'notStarted', 'requested'];
const tiers: RankTier[] = ['top1', 'top2', 'top3', 'top4', 'top5', 'top6', 'top7', 'unknown'];
const badges: BadgeKind[] = ['home', 'facility', 'booked', 'measured', 'skipped', 'dnt'];
const kids = [
  { name: 'Leo', age: 14, colour: 'blue' as const },
  { name: 'Mia', age: 11, colour: 'red' as const },
  { name: 'Ava', age: 9, colour: 'green' as const },
];
const monograms = ['Team Handball', 'gymnastics', 'lacrosse', 'cross_country_track_and_field', 'ice_hockey', 'kabaddi'];

function Cell({ cap, children }: { cap: string; children: React.ReactNode }) {
  return <div className="demo__cell"><span className="demo__cap">{cap}</span>{children}</div>;
}

export default function ComponentsDemo() {
  const [gender, setGender] = useState<string | null>('Female');
  const [unit, setUnit] = useState<string | null>(null);
  const [inApp, setInApp] = useState(true);
  const [email, setEmail] = useState(false);
  const [highlight, setHighlight] = useState(true);
  const [positions, setPositions] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [tab, setTab] = useState('Mia');

  return (
    <VhThemeProvider className="demo">
      <main className="demo__in">
        <header className="demo__top">
          <div>
            <h1>Varsity Heritage components</h1>
            <p>B3a core components in every state. Development only: this page is not in production builds.</p>
          </div>
          <Button variant="contained" color="gold" onClick={() => setSheet(true)} startIcon={<VhIcon name="chevron-up" />}>Open bottom sheet</Button>
        </header>

        <CardFrame id="demo-tokens" title="Tokens" component="section">
          <div className="demo__grid demo__grid--wide">
            <Cell cap="Athlete colours (white text, AA 4.5:1)">
              <div className="demo__sw">
                {athleteColourNames.map((c) => (
                  <div className="demo__swatch" key={c}>
                    <div style={{ background: athleteColours[c] }}>{athleteColourLabels[c][0]}</div>
                    <p><b>{athleteColourLabels[c]}</b> <code>{athleteColours[c]}</code><br />{contrastRatio('#FFFFFF', athleteColours[c]).toFixed(2)}:1</p>
                  </div>
                ))}
              </div>
            </Cell>
            <Cell cap="Type (self-hosted)">
              <div className="demo__type">
                <span style={{ fontFamily: 'var(--font-display)', fontSize: 28 }}>Graduate · Tryout scorecard</span>
                <span style={{ fontFamily: 'var(--font-body)', fontSize: 17 }}>Barlow 400 · <span style={{ fontWeight: 500 }}>500</span> · <span style={{ fontWeight: 600 }}>600</span> · <b>700</b>. Fill any box, in any order.</span>
                <span style={{ fontFamily: 'var(--font-label)', fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase' }}>Barlow Condensed 700 · Ranking sharpness</span>
                <span style={{ fontFamily: 'var(--font-label)', fontWeight: 500 }}>Barlow Condensed 500 · <span style={{ fontWeight: 600 }}>600</span></span>
                <span style={{ fontFamily: 'var(--font-num)', fontSize: 22 }}><b>148 cm</b> · 1.71 (Courier Prime 700 / 400)</span>
                <span style={{ fontFamily: 'var(--font-script)', fontSize: 30, color: 'var(--red-600)' }}>Yellowtail · Mia</span>
              </div>
            </Cell>
          </div>
        </CardFrame>

        <CardFrame id="demo-letter-patches" title="Letter patches" component="section">
          <div className="demo__grid">
            {(['md', 'sm', 'lg'] as const).map((size) => (
              <Cell key={size} cap={`Four states · ${size}`}>
                <div className="demo__row">{states.map((s) => <LetterPatch key={s} letter="T" state={s} size={size} />)}</div>
              </Cell>
            ))}
            <Cell cap="Mia: S M A R earned, T requested">
              <LetterPatches states={{ S: 'earned', M: 'earned', A: 'earned', R: 'earned', T: 'requested' }} />
            </Cell>
            <Cell cap="Ava: S M earned, A in progress">
              <LetterPatches states={{ S: 'earned', M: 'earned', A: 'inProgress' }} size="sm" />
            </Cell>
            <Cell cap="On navy (strip)">
              <div className="demo__navy"><LetterPatches states={{ S: 'earned', M: 'earned', A: 'earned', R: 'earned', T: 'notStarted' }} size="sm" /></div>
            </Cell>
          </div>
        </CardFrame>

        <CardFrame id="demo-sharpness-ruler" title="Sharpness ruler" component="section">
          <div className="demo__grid demo__grid--wide">
            <Cell cap="Full · 61"><SharpnessRuler value={61} /></Cell>
            <Cell cap="Full · 0"><SharpnessRuler value={0} /></Cell>
            <Cell cap="Slim · 58"><SharpnessRuler value={58} variant="slim" /></Cell>
            <Cell cap="Slim · 32"><SharpnessRuler value={32} variant="slim" /></Cell>
            <Cell cap="Full, inverse · 100"><div className="demo__navy"><SharpnessRuler value={100} inverse /></div></Cell>
            <Cell cap="Slim, inverse · 61"><div className="demo__navy"><SharpnessRuler value={61} variant="slim" inverse /></div></Cell>
          </div>
        </CardFrame>

        <CardFrame id="demo-stamps-and-marks" title="Stamps and marks" component="section">
          <div className="demo__grid">
            <Cell cap="Stamp: NS, DNT, coach">
              <div className="demo__row"><Stamp kind="ns" /><Stamp kind="dnt" /><Stamp kind="coach" /><Stamp kind="ns" short /></div>
            </Cell>
            <Cell cap="Marks: check (stamped), lock (profile)">
              <div className="demo__row"><CheckMark /><LockMark /><CheckMark size="lg" /><LockMark size="lg" /></div>
            </Cell>
            <Cell cap="In a box">
              <div className="demo__row">
                <div className="demo__box"><span className="demo__l">Height</span><span className="demo__v">148<small>cm</small></span><CheckMark decorative /></div>
                <div className="demo__box"><span className="demo__l">Age</span><span className="demo__v">11<small>yrs</small></span><LockMark decorative /></div>
              </div>
            </Cell>
            <Cell cap="In a box: NS, DNT, coach">
              <div className="demo__row">
                <div className="demo__box demo__box--ns"><span className="demo__l">Face type</span><span className="demo__n"><Stamp kind="ns" /></span></div>
                <div className="demo__box demo__box--ns"><span className="demo__l">Long jump</span><span className="demo__n"><Stamp kind="dnt" /></span></div>
                <div className="demo__box"><span className="demo__l">Shuttle run</span><span className="demo__v">11.9<small>s</small></span><span style={{ position: 'absolute', right: 6, bottom: 6 }}><Stamp kind="coach" /></span></div>
              </div>
            </Cell>
          </div>
        </CardFrame>

        <CardFrame id="demo-athlete-colour-dot-avatar-tab" title="Athlete colour: dot, avatar, tab" component="section">
          <div className="demo__grid demo__grid--wide">
            <Cell cap="Dots (with the name beside)">
              <div className="demo__row">{athleteColourNames.map((c) => <span key={c} className="demo__row" style={{ gap: 6 }}><AthleteDot colour={c} />{athleteColourLabels[c]}</span>)}</div>
            </Cell>
            <Cell cap="Avatars sm, md, lg, xl">
              <div className="demo__row">
                {(['sm', 'md', 'lg', 'xl'] as const).map((s) => <AthleteAvatar key={s} name="Mia" colour="red" size={s} />)}
                {athleteColourNames.map((c) => <AthleteAvatar key={c} name={athleteColourLabels[c]} colour={c} size="lg" />)}
              </div>
            </Cell>
            <Cell cap="Avatar buttons (drawn 30, hit 44)">
              <div className="demo__row" style={{ gap: 6 }}>
                {kids.map((k) => <AthleteAvatarButton key={k.name} name={k.name} colour={k.colour} aria-pressed={tab === k.name} onClick={() => setTab(k.name)} />)}
              </div>
            </Cell>
            <Cell cap="Tab row: the raised tab is the athlete on screen">
              <AthleteTabRow>
                {kids.map((k) => <AthleteTab key={k.name} {...k} active={tab === k.name} onClick={() => setTab(k.name)} />)}
              </AthleteTabRow>
            </Cell>
            <Cell cap="Raised tab in each colour">
              <div className="demo__row">
                {athleteColourNames.map((c) => <AthleteTab key={c} name={athleteColourLabels[c]} colour={c} active />)}
              </div>
            </Cell>
          </div>
        </CardFrame>

        <CardFrame id="demo-sport-patches" title="Sport patches" component="section">
          <div className="demo__grid">
            <Cell cap="8 drawn · lg">
              <div className="demo__row">
                {['volleyball', 'rowing', 'swimming', 'basketball', 'tennis', 'badminton', 'fencing', 'soccer'].map((s) => <SportPatch key={s} sport={s} size="lg" label={s} />)}
              </div>
            </Cell>
            <Cell cap="Monograms from any key · lg">
              <div className="demo__row">{monograms.map((s) => <SportPatch key={s} sport={s} size="lg" label={`${s} (${sportMonogram(s)})`} />)}</div>
            </Cell>
            <Cell cap="Sizes md, lg, xl">
              <div className="demo__row">
                <SportPatch sport="volleyball" /><SportPatch sport="volleyball" size="lg" /><SportPatch sport="volleyball" size="xl" />
                <SportPatch sport="gymnastics" /><SportPatch sport="gymnastics" size="lg" /><SportPatch sport="gymnastics" size="xl" />
              </div>
            </Cell>
          </div>
        </CardFrame>

        <CardFrame id="demo-rank-chips-and-pips" title="Rank chips and pips" component="section">
          <div className="demo__grid">
            <Cell cap="Ranking chip, all tiers">
              <div className="demo__row">{tiers.map((t) => <RankChip key={t} tier={t} />)}</div>
            </Cell>
            <Cell cap="Glyph only (named for screen readers)">
              <div className="demo__row">{tiers.map((t) => <RankChip key={t} tier={t} short />)}</div>
            </Cell>
            <Cell cap="Pips: how much a sport uses a measure">
              <div className="demo__row" style={{ fontSize: 13, color: 'var(--ink-2)' }}>
                <Pips level={3} /> a lot <Pips level={2} /> some <Pips level={1} /> a little <Pips level={0} /> not used
              </div>
            </Cell>
          </div>
        </CardFrame>

        <div className="demo__grid demo__grid--wide" id="demo-cards">
          <CardFrame title="Card frame" actions={<Button size="small" startIcon={<VhIcon name="edit" />}>Edit</Button>}>A titled card: header rule, body, an action on the right.</CardFrame>
          <CardFrame accent="red" title="Mia" titleAs="h3">An athlete card: Mia’s colour along the top.</CardFrame>
          <CardFrame>A plain card with no header.</CardFrame>
          <CardFrame title="Flush body" flush>
            {['Combine Day', 'Time to measure again'].map((t) => (
              <div key={t} style={{ padding: '10px 18px', borderBottom: '1px solid var(--line)' }}>{t}</div>
            ))}
          </CardFrame>
        </div>

        <CardFrame id="demo-bottom-sheet-and-toasts" title="Bottom sheet and toasts" component="section">
          <div className="demo__grid demo__grid--wide">
            <Cell cap="Bottom sheet, drawn in place (the button above opens the modal one)">
              <BottomSheetPanel title="Height" onClose={() => {}}
                footer={<><Button>Not sure</Button><Button variant="contained" color="gold">Stamp it</Button></>}>
                <p style={{ margin: 0, fontSize: 15, color: 'var(--ink-2)' }}>Stand tall against a wall, heels touching it. Read from the floor to the top of the head.</p>
              </BottomSheetPanel>
            </Cell>
            <Cell cap="Toasts: ok, top, info, switch, error">
              <div style={{ display: 'grid', gap: 10 }}>
                <ToastCard kind="ok" title="Stamped" text="Height is on the card. Standings updated." onClose={() => {}} />
                <ToastCard kind="top" title="New No. 1: Volleyball" text="Wing span moved it up two places." />
                <ToastCard kind="info" title="Combine Day confirmed" text="Sat 13 Mar, 10:30 at Northside." />
                <ToastCard kind="switch" title="Now showing Leo" onClose={() => {}} />
                <ToastCard kind="err" title="The board did not update" text="Your box is saved. We will try again in a moment." onClose={() => {}} />
              </div>
            </Cell>
          </div>
        </CardFrame>

        <CardFrame id="demo-chips-badges-tags" title="Chips, badges, tags" component="section">
          <div className="demo__grid">
            <Cell cap="Filter chips (toggle)">
              <div className="demo__row">
                <FilterChip pressed={highlight} icon="star" onClick={() => setHighlight(!highlight)}>Highlight Mia’s sports</FilterChip>
                <FilterChip pressed={positions} onClick={() => setPositions(!positions)}>Show positions</FilterChip>
              </div>
            </Cell>
            <Cell cap="Status badges">
              <div className="demo__row">{badges.map((b) => <Badge key={b} kind={b} />)}<Badge kind="booked">Requested 5 Dec</Badge></div>
            </Cell>
            <Cell cap="Tags">
              <div className="demo__row">
                <Tag variant="plays" colour="red">Plays volleyball</Tag><Tag variant="plays" colour="blue">Plays</Tag>
                <Tag variant="est">Estimate</Tag><Tag>Placeholder text</Tag><Tag variant="new">New</Tag>
                <Tag variant="gold">Combine Day</Tag><Tag variant="green">Saved</Tag>
              </div>
            </Cell>
          </div>
        </CardFrame>

        <div className="demo__grid demo__grid--wide" id="demo-empty">
          <CardFrame title="Empty state">
            <EmptyState title="No marks on the card yet" text="Stamp your first box and the sports line up here. Age and height are a good place to start."
              action={<Button variant="contained" color="gold" startIcon={<VhIcon name="edit" />}>Start with height</Button>} />
          </CardFrame>
          <CardFrame title="Empty state, compact">
            <EmptyState compact title="No requests yet" text="Combine Day requests show here." />
            <EmptyState compact illustration={null} title="Nothing to show" />
          </CardFrame>
        </div>

        <CardFrame id="demo-controls" title="Controls" component="section">
          <div className="demo__grid demo__grid--wide">
            <Cell cap="Segmented control">
              <SegmentedControl label="Gender" value={gender} onChange={setGender} options={[{ value: 'Female', label: 'Girl' }, { value: 'Male', label: 'Boy' }]} />
              <SegmentedControl label="Units" value={unit} onChange={setUnit} options={[{ value: 'cm', label: 'cm' }, { value: 'in', label: 'in' }, { value: 'ftin', label: 'ft + in' }]} />
              <SegmentedControl label="Gender (disabled)" value="Male" onChange={() => {}} disabled options={[{ value: 'Female', label: 'Girl' }, { value: 'Male', label: 'Boy' }]} />
            </Cell>
            <Cell cap="Switch: on, off, disabled">
              <div className="demo__toggle"><span id="sw1">Combine Day<small>in app</small></span><Switch labelledBy="sw1" checked={inApp} onChange={setInApp} /></div>
              <div className="demo__toggle"><span id="sw2">Time to measure again<small>email</small></span><Switch labelledBy="sw2" checked={email} onChange={setEmail} /></div>
              <div className="demo__toggle"><span id="sw3">Results in<small>disabled</small></span><Switch labelledBy="sw3" checked={false} onChange={() => {}} disabled /></div>
            </Cell>
            <Cell cap="Buttons (MUI, restyled)">
              <div className="demo__row">
                <Button variant="contained" color="primary">Next box</Button>
                <Button variant="contained" color="gold" startIcon={<VhIcon name="check" />}>Stamp it</Button>
                <Button variant="contained" color="secondary" startIcon={<VhIcon name="ticket" />}>Book Combine Day</Button>
                <Button>Not sure</Button>
                <Button variant="text">Not now</Button>
                <Button size="small">Small</Button>
                <Button size="large" variant="contained" color="primary">Large</Button>
                <Button disabled>Disabled</Button>
              </div>
            </Cell>
          </div>
        </CardFrame>

        <CardFrame id="demo-icons" title={`Icons (${vhIconNames.length})`} component="section">
          <div className="demo__icons">
            {vhIconNames.map((n) => <div className="demo__icon" key={n}><VhIcon name={n} size={24} />{n}</div>)}
          </div>
        </CardFrame>

        <CardFrame id="demo-pronouns-from-gender" title="Pronouns from gender" component="section">
          <div className="demo__grid">
            {['Female', 'Male', undefined].map((g) => {
              const p = pronounsFor(g);
              return <Cell key={g ?? 'none'} cap={g ?? 'No gender'}><span>{p.subject} · {p.object} · {p.possessive} · {p.reflexive}: “Removes {p.possessive} scorecard.”</span></Cell>;
            })}
          </div>
        </CardFrame>
      </main>

      <BottomSheet open={sheet} onClose={() => setSheet(false)} title="Switch athlete"
        footer={<Button variant="contained" onClick={() => setSheet(false)}>Done</Button>}>
        <div style={{ display: 'grid', gap: 8 }}>
          {kids.map((k) => (
            <span key={k.name} style={{ display: 'flex', gap: 10, alignItems: 'center' }}><AthleteAvatar name={k.name} colour={k.colour} />{k.name}, {k.age}</span>
          ))}
        </div>
      </BottomSheet>
    </VhThemeProvider>
  );
}
