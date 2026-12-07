// Development only (/dev/shell): the shell with the bell and its notifications panel (G1-C7), as the app wires it.
import { AuthProvider } from '../components/common/AuthProvider';
import { useNotificationsBell } from '../features/notifications';
import { AppShell } from '../features/shell/AppShell';
import { AthleteSync } from '../routing/AthleteSync';
import { VhThemeProvider } from '../theme/vh/VhThemeProvider';

import '../features/states/states.css';

export default function ShellBellDemo() {
  const notifications = useNotificationsBell();
  return (
    <AuthProvider>
      <AppShell notifications={notifications}>
        <AthleteSync />
        <VhThemeProvider>
          <section className="vh-soon" data-testid="shell-bell-demo">
            <h1>Shell with the bell</h1>
            <p>The bell, its count and the notifications panel (G1-C7), for a signed-in parent.</p>
            <p>Panel open: {notifications?.open ? 'yes' : 'no'}</p>
          </section>
        </VhThemeProvider>
      </AppShell>
    </AuthProvider>
  );
}
