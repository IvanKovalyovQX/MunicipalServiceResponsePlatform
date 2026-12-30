import type { ReactNode } from 'react';
import { Icon, type IconName } from './icon.tsx';
import styles from './ui.module.css';

export type BadgeTone = 'waiting' | 'progress' | 'resolved' | 'rejected' | 'neutral';

export interface BadgeProps {
  readonly tone: BadgeTone;
  readonly icon: IconName;
  /** The word. Neither the colour nor the icon says anything that is not in it. */
  readonly children: ReactNode;
}

export const Badge = ({ tone, icon, children }: BadgeProps) => (
  <span className={`${styles.badge} ${styles[tone]}`}>
    <Icon name={icon} />
    {children}
  </span>
);
