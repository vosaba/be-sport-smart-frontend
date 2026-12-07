import { type ReactNode, useId } from 'react';

import { VhIcon, type VhIconName } from '../../../components/vh';

export interface AccountCardProps {
  icon: VhIconName;
  title: string;
  /** Inside the phone's sheet: the content only (the sheet's title names it). */
  bare?: boolean;
  id?: string;
  children: ReactNode;
}

/** One account card (design .card.acc): an icon heading in the label face, then the content. */
export function AccountCard({ icon, title, bare = false, id, children }: AccountCardProps) {
  const headingId = useId();
  if (bare) return <div className="acc-bare">{children}</div>;
  return (
    <section className="acc-card" aria-labelledby={headingId} id={id}>
      <h3 id={headingId}><VhIcon name={icon} />{title}</h3>
      {children}
    </section>
  );
}
