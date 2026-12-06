// Development only (/dev/growth): G3's growth data (C1) for the current athlete, inside the shell, so the athlete tabs
// switch it. The Growth page itself is G3-C3's (/growth).
import { AuthProvider } from '../components/common/AuthProvider';
import { CardFrame } from '../components/vh';
import { shortDateYear } from '../domain/dates';
import { aboutCm, changeBetween, changeText, formatAge, sinceCm, sinceWords } from '../domain/growth';
import type { GrowthData } from '../domain/growthData';
import { useGrowth } from '../features/growth/useGrowth';
import { useNotificationsBell } from '../features/notifications';
import { AppShell } from '../features/shell/AppShell';
import { AthleteSync } from '../routing/AthleteSync';
import { useAthleteStore } from '../stores/AthleteStore';
import { VhThemeProvider } from '../theme/vh/VhThemeProvider';

import './demo.css';

const dash = '—';
const num = (n: number | null | undefined) => (n === null || n === undefined ? dash : String(n));

/** The velocity worked by hand, for the C1 acceptance check. */
function velocityByHand(data: GrowthData): string {
  const latest = data.heights[data.heights.length - 1];
  if (!latest || data.metrics.heightAt18 === null) return dash;
  const years = 18 - latest.ageMonths / 12;
  return `(${data.metrics.heightAt18} − ${latest.cm}) / (18 − ${latest.ageMonths}/12) = ${(data.metrics.heightAt18 - latest.cm).toFixed(2)} / ${years.toFixed(4)} = ${((data.metrics.heightAt18 - latest.cm) / years).toFixed(4)}`;
}

function GrowthDataView({ data }: { data: GrowthData }) {
  const { state } = data;
  return (
    <dl className="demo__dl" data-testid="growth-data">
      <dt>Athlete</dt><dd>{data.subject.name ?? dash} · born {data.subject.birthMonth}/{data.subject.birthYear} · today {shortDateYear(data.today)} ({formatAge(data.ageMonthsToday)})</dd>
      <dt>State</dt>
      <dd data-testid="growth-kind">
        {state.kind}
        {state.noWeight && ' · noWeight'}{state.adult && ' · adult'}{state.velocityTooClose && ' · velocityTooClose'}
        {state.heightAt18Missing && ' · heightAt18Missing'}{state.bmiMissing && ' · bmiMissing'}{state.bmiAt18Missing && ' · bmiAt18Missing'}
      </dd>
      <dt>Heights</dt>
      <dd>
        <ol className="demo__list" data-testid="growth-heights">
          {data.heights.map((h, i) => (
            <li key={h.date}>{shortDateYear(h.date)} · {formatAge(h.ageMonths)} · {String(h.cm)} cm · {changeText(changeBetween(data.heights[i - 1], h))}{h.source === 'Coach' ? ' · by a coach' : ''}</li>
          ))}
        </ol>
      </dd>
      <dt>Weight</dt><dd>{data.latestWeight ? `${data.latestWeight.kg} kg on ${shortDateYear(data.latestWeight.date)}` : dash}</dd>
      <dt>Metrics</dt><dd data-testid="growth-metrics">BMI {num(data.metrics.bmi)} · BMI at 18 {num(data.metrics.bmiAt18)} · height at 18 {num(data.metrics.heightAt18)} (about {num(aboutCm(data.metrics.heightAt18))} cm)</dd>
      <dt>Velocity</dt><dd data-testid="growth-velocity">{data.velocity === null ? dash : `${data.velocity.toFixed(1)} cm/year`} · by hand: {velocityByHand(data)}</dd>
      <dt>Since</dt><dd>{data.since ? `Since ${shortDateYear(data.since.fromDate)}: ${sinceCm(data.since)}, ${sinceWords(data.since)}` : dash}</dd>
      <dt>Measure again</dt>
      <dd data-testid="growth-remeasure">{data.remeasure ? `${data.remeasure.due ? 'due' : 'not due'}${data.remeasure.dueOn ? ` · dueOn ${shortDateYear(data.remeasure.dueOn)}` : ''}` : 'none (guest)'}</dd>
      <dt>Based on</dt><dd>{data.basedOn ? shortDateYear(data.basedOn) : dash}</dd>
    </dl>
  );
}

/** The shell's tabs open the scorecard off athlete pages; this row switches the athlete and stays here. */
function AthletePicker() {
  const athletes = useAthleteStore((s) => s.athletes);
  const selected = useAthleteStore((s) => s.selectedAthleteId);
  return (
    <div className="demo__row" role="group" aria-label="Athlete">
      {athletes.map((a) => (
        <button key={a.id} type="button" className="demo__btn" aria-pressed={a.id === selected}
          onClick={() => useAthleteStore.getState().selectAthlete(a.id, 'tab')}>{a.name}</button>
      ))}
    </div>
  );
}

function LiveGrowth() {
  const { data, status, retry } = useGrowth();
  return (
    <CardFrame title="useGrowth() for the current athlete" actions={<button type="button" className="demo__btn" onClick={retry}>Retry</button>}>
      <p className="demo__note" data-testid="growth-status">Status: {status}</p>
      {data ? <GrowthDataView data={data} /> : <p>No data yet.</p>}
    </CardFrame>
  );
}

export default function GrowthDemo() {
  const notifications = useNotificationsBell();
  return (
    <AuthProvider>
      <AppShell notifications={notifications}>
        <AthleteSync />
        <VhThemeProvider>
          <div className="demo demo--growth" data-testid="growth-demo">
            <div className="demo__in">
              <div className="demo__top">
                <div>
                  <h1>Growth data</h1>
                  <p>G3's growth data for the athlete in the tab above. The Growth page itself is G3-C3's.</p>
                </div>
                <AthletePicker />
              </div>
              <LiveGrowth />
            </div>
          </div>
        </VhThemeProvider>
      </AppShell>
    </AuthProvider>
  );
}
