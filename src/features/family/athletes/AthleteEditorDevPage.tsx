import Button from '@mui/material/Button';
import { useState } from 'react';

import { AthleteAvatar, VhIcon } from '../../../components/vh';
import { ageOn } from '../../../domain/age';
import { now } from '../../../domain/clock';
import { useAthleteStore } from '../../../stores/AthleteStore';
import { athleteColourLabels } from '../../../theme/vh/tokens';
import { VhThemeProvider } from '../../../theme/vh/VhThemeProvider';
import { playsLine } from '../../shell/playsLine';

import { openAdd, openEdit } from './athleteEditorStore';

import './athletes.css';

/**
 * Development only (/dev/athletes, registered when import.meta.env.DEV): the parent's athletes with "Edit" buttons
 * and "Add athlete", calling openEdit and openAdd, so G4-C3 can be checked before the Family page exists. C5 removes
 * it. Not translated.
 */
export default function AthleteEditorDevPage() {
  const athletes = useAthleteStore((s) => s.athletes);
  const status = useAthleteStore((s) => s.status);
  const [last, setLast] = useState<string>('');
  const today = now();

  const report = (what: string) => (a: { name: string } | null) => setLast(a ? `${what}: ${a.name}` : `${what}: cancelled`);

  return (
    <VhThemeProvider>
      <section className="af-devpage" data-testid="dev-athletes">
        <h1>Athletes (dev)</h1>
        <p>Development page for G4-C3: add, edit and delete through the real editor. Family (G4-C5) replaces it.</p>
        {status !== 'ready' && <p role="status">Athletes: {status}</p>}
        <ul className="af-devlist" aria-label="Athletes">
          {athletes.map((a) => (
            <li key={a.id} style={{ ['--kc' as string]: `var(--athlete-${a.colour})` }}>
              <AthleteAvatar name={a.name} colour={a.colour} size="lg" />
              <span>
                <b>{a.name}</b>
                <small>
                  {ageOn(a.birthYear, a.birthMonth, today)} · {a.gender === 'Female' ? 'Girl' : 'Boy'} · {athleteColourLabels[a.colour]}
                  {a.plays.length > 0 && ` · ${playsLine(a.plays)}`}
                </small>
              </span>
              <Button size="small" startIcon={<VhIcon name="edit" />} onClick={() => openEdit(a.id).then(report('Edit'))} aria-label={`Edit ${a.name}`}>Edit</Button>
            </li>
          ))}
        </ul>
        {status === 'ready' && athletes.length === 0 && <p>No athletes yet.</p>}
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <Button variant="contained" color="primary" startIcon={<VhIcon name="plus" />} onClick={() => openAdd().then(report('Add'))}>Add athlete</Button>
          <Button onClick={() => openAdd({}, { navigate: false }).then(report('Add, no navigation'))}>Add without navigating</Button>
        </div>
        <output data-testid="dev-last">{last}</output>
      </section>
    </VhThemeProvider>
  );
}
