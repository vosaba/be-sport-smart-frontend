// `/shared/:code` (G6-C6, p11 B "The scoreboard, read only"): the card a parent shares with a teen, read-only, without
// signing in. No app shell and no sign-in check: the page draws its own slim bar and makes only anonymous calls, so
// a bad or old code can never end anyone's session. The card is the Scorecard's own parts with `readOnly` (G1), the
// rows are G2's table and list, the athlete comes through the 'shared' AthleteSource.
import useMediaQuery from '@mui/material/useMediaQuery';
import { useCallback } from 'react';
import { useParams } from 'react-router-dom';

import { ScorecardSkeleton } from '../features/scorecard/ScorecardSkeleton';
import type { Translate } from '../features/scorecard/translate';
import { SharedBar } from '../features/shared/SharedBar';
import { isEmptyCard, SharedCardView } from '../features/shared/SharedCardView';
import { loadingText } from '../features/shared/sharedCopy';
import { SharedProblem } from '../features/shared/SharedProblem';
import { useSharedCard, useSharedSource } from '../features/shared/sharedSource';
import { useNoIndexMeta } from '../features/shared/useNoIndexMeta';
import { PHONE_QUERY } from '../features/shell/useShell';
import { useStaticTranslation } from '../hooks/UseTranslation';
import { AthleteSourceProvider } from '../stores/athleteSource';
import { VhThemeProvider } from '../theme/vh/VhThemeProvider';

import '../features/shared/shared.css';

export function SharedCardPage() {
  const { code = '' } = useParams();
  useNoIndexMeta();
  const phone = useMediaQuery(PHONE_QUERY, { noSsr: true });
  const { t: ts } = useStaticTranslation();
  const t: Translate = useCallback((key, options) => ts(key, options ?? {}) as string, [ts]);
  const { load, reload } = useSharedCard(code);
  const source = useSharedSource(load, reload);
  const retry = useCallback(() => { void reload(); }, [reload]);
  const athlete = source?.athlete ?? null;

  let body;
  let named = false;
  if (load.state === 'off' || load.state === 'rateLimited') {
    body = <SharedProblem kind={load.state} name={null} t={t} />;
  } else if (load.state === 'error' || source?.status === 'error') {
    body = <SharedProblem kind="error" name={null} onRetry={retry} t={t} />;
  } else if (!source || source.status === 'loading' || source.results === null) {
    body = <ScorecardSkeleton phone={phone} label={loadingText(t)} />;
  } else if (isEmptyCard(source.latest)) {
    body = <SharedProblem kind="empty" name={athlete?.name ?? null} t={t} />;
  } else {
    named = true;
    body = <AthleteSourceProvider source={source}><SharedCardView source={source} /></AthleteSourceProvider>;
  }

  return (
    <VhThemeProvider className="shr-page sc-page st-page">
      <SharedBar athlete={named ? athlete : null} phone={phone} t={t} />
      {body}
    </VhThemeProvider>
  );
}
