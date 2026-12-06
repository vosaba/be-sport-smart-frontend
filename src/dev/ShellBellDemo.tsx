// Development only (/dev/shell): the shell with the bell drawn, as G1-C7 will wire it. In the app the bell stays
// hidden until the notifications panel exists, so it is never a dead button. The panel itself is G1-C7's.
import { useState } from 'react';

import { AuthProvider } from '../components/common/AuthProvider';
import { AppShell } from '../features/shell/AppShell';
import { AthleteSync } from '../routing/AthleteSync';
import { VhThemeProvider } from '../theme/vh/VhThemeProvider';

import '../features/states/states.css';

export default function ShellBellDemo() {
  const [open, setOpen] = useState(false);
  return (
    <AuthProvider>
      <AppShell notifications={{ unread: 2, open, onToggle: () => setOpen((o) => !o) }}>
        <AthleteSync />
        <VhThemeProvider>
          <section className="vh-soon" data-testid="shell-bell-demo">
            <h1>Shell with the bell</h1>
            <p>The bell and its count, as G1-C7 will wire them. The notifications panel is G1-C7&apos;s.</p>
            <p>Bell pressed: {open ? 'yes' : 'no'}</p>
          </section>
        </VhThemeProvider>
      </AppShell>
    </AuthProvider>
  );
}
