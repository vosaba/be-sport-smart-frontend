// What runs when the connection comes back (G6-C7, ConnectionStore.onReconnect): the stores' own retries, only for
// what actually failed. Nothing here shows a message; each store's page draws its own state.
import { useAthleteStore } from '../../stores/AthleteStore';
import { useMeasuresStore } from '../../stores/MeasuresStore';
import { useSportCatalogStore } from '../../stores/SportCatalogStore';
import { useNotificationsStore } from '../notifications/notificationsStore';
import { flushPendingStamps } from '../scorecard/pendingStampsStore';

const quiet = (p: Promise<unknown>): void => {
  p.catch(() => undefined);
};

export function retryAfterReconnect(): void {
  // G1-C6's queue: the stamps kept on this device (it does nothing until GetAthletes has answered for the parent).
  quiet(flushPendingStamps());

  const athletes = useAthleteStore.getState();
  if (athletes.status === 'error') {
    quiet(athletes.loadAthletes());
  } else if (athletes.status === 'ready' && athletes.selectedAthleteId) {
    const id = athletes.selectedAthleteId;
    if (athletes.values[id]?.error || athletes.results[id]?.error) quiet(athletes.refreshAthlete(id));
  }

  const measures = useMeasuresStore.getState();
  if (measures.status === 'error') quiet(measures.retry());

  const catalogue = useSportCatalogStore.getState();
  if (!catalogue.catalogue && catalogue.status === 'waiting') quiet(catalogue.retryNow());

  const notifications = useNotificationsStore.getState();
  if (notifications.failed && notifications.context) quiet(notifications.retry());
}
