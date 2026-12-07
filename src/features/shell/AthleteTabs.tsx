import type { MouseEvent } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router-dom';

import { AthleteTab, VhIcon } from '../../components/vh';
import type { AthleteView } from '../../domain/athlete';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { routes } from '../../routes';

import { AthleteSwitchMenu } from './AthleteSwitchMenu';
import { DESKTOP_MENU_FROM, type ShellModel } from './useShell';

/** A plain left click; a modified click (new tab, new window) follows the link's own address. */
const plainClick = (e: MouseEvent) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

function FamilyTab({ on }: { on: boolean }) {
  const { t } = useStaticTranslation();
  return (
    <RouterLink to={routes.family} className={on ? 'vh-atab vh-atab--fam vh-atab--on' : 'vh-atab vh-atab--fam'} aria-current={on ? 'true' : undefined}>
      <VhIcon name="family" /><b>{t('shell.nav.family')}</b>
    </RouterLink>
  );
}

function SkeletonTabs() {
  return (
    <>
      {[0, 1, 2].map((i) => (
        <span key={i} className="vh-atab vh-atab--skel" aria-hidden="true"><span className="vh-av" /><i /></span>
      ))}
    </>
  );
}

export interface AthleteTabsProps {
  shell: ShellModel;
  /** Athletes still loading: skeleton tabs. */
  loading?: boolean;
}

/**
 * The athlete row of shell B: one tab per athlete in their colour, the current one raised (only on athlete pages),
 * and the Family tab at the far end (raised on /family and /combine-day). From 7 athletes a pill and a menu.
 */
export function AthleteTabs({ shell, loading = false }: AthleteTabsProps) {
  const { t } = useStaticTranslation();
  const navigate = useNavigate();
  const { athletes, raisedId, pageKind } = shell;
  const familyOn = pageKind === 'family';

  let row;
  if (loading) {
    row = <><span className="shell-sr" role="status">{t('shell.athletesLoading')}</span><SkeletonTabs /></>;
  } else if (athletes.length >= DESKTOP_MENU_FROM) {
    row = (
      <AthleteSwitchMenu athletes={athletes} raisedId={raisedId}
        onAthlete={(id) => shell.switchTo(id, 'avatar')} onFamily={() => navigate(routes.family)} />
    );
  } else {
    row = athletes.map((a: AthleteView) => {
      const name = a.name ?? '';
      return (
        <AthleteTab key={a.id} name={name} colour={a.colour} age={a.age ?? undefined} active={a.id === raisedId} current="true"
          title={name.length > 14 ? name : undefined} href={shell.hrefFor(a.id)}
          onClick={(e) => {
            if (!plainClick(e)) return;
            e.preventDefault();
            shell.switchTo(a.id, 'tab');
          }} />
      );
    });
  }

  return (
    <nav className={loading ? 'vh-atabs shell-tabs shell-tabs--busy' : 'vh-atabs shell-tabs'} aria-label={t('shell.athletesNav')} aria-busy={loading || undefined}>
      {row}
      <span className="shell-sp" />
      <FamilyTab on={familyOn} />
    </nav>
  );
}
