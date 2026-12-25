import { useTranslation } from '@msrp/i18n';
import { useState, type ReactNode } from 'react';
import { Tabs } from '../tabs.tsx';
import styles from './complaints.module.css';

export interface ObjectComplaintsProps {
  /** Leads to the form. Missing for an object that is no longer on the map. */
  readonly submitLink?: ReactNode;
  readonly history: ReactNode;
  readonly mine: ReactNode;
}

/** In the window of an object: the way to the form, its history and the own complaints (CMP-01). */
export function ObjectComplaints({ submitLink, history, mine }: ObjectComplaintsProps) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState('history');
  return (
    <div className={styles.block}>
      {submitLink && <div>{submitLink}</div>}
      <Tabs
        label={t('complaint.history')}
        tabs={[
          { id: 'history', label: t('complaint.history') },
          { id: 'mine', label: t('complaint.mine') },
        ]}
        selected={selected}
        onSelect={setSelected}
      >
        {selected === 'history' ? history : mine}
      </Tabs>
    </div>
  );
}

/** Instead of the own complaints of somebody who is not signed in. */
export function SignInToSee({ signIn }: { signIn: ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className={styles.block}>
      <p>{t('complaint.mineGuest')}</p>
      <div>{signIn}</div>
    </div>
  );
}
