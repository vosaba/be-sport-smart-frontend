import { Link } from 'react-router-dom';

import { Tag, VhIcon } from '../../components/vh';
import { routes } from '../../routes';

import type { Translate } from './translate';

/** "Projected height at 18: about {cm} cm" from the metric height_at_18 (whole cm, Math.round, as G3's aboutCm). */
export function GrowthLine({ heightAt18, name, t, link = true }: { heightAt18: number | null; name: string | null; t: Translate; link?: boolean }) {
  const pat = <span className="sc-gline__pat" aria-hidden="true"><VhIcon name="growth" /></span>;
  const go = <span className="sc-gline__go" aria-hidden="true">{t('scorecard.growth.go', { defaultValue: 'Growth' })}<VhIcon name="arrow-right" /></span>;
  const known = heightAt18 !== null && Number.isFinite(heightAt18);
  const body = known ? (
    <span>
      <b>{t('scorecard.growth.title', { defaultValue: 'Projected height at 18: about {{cm}} cm', cm: Math.round(heightAt18) })}</b>
      <small>
        <Tag variant="est">{t('scorecard.growth.estimate', { defaultValue: 'Estimate' })}</Tag>
        {name
          ? t('scorecard.growth.from', { defaultValue: 'From {{name}}’s age, gender and height today.', name })
          : t('scorecard.growth.fromNoName', { defaultValue: 'From age, gender and height today.' })}
      </small>
    </span>
  ) : (
    <span><b>{t('scorecard.growth.none', { defaultValue: 'Projected height at 18 appears once Height is stamped.' })}</b></span>
  );
  if (!link) return <div className="sc-gline">{pat}{body}</div>;
  return <Link className="sc-gline" to={routes.growth}>{pat}{body}{go}</Link>;
}
