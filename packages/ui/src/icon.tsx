import styles from './ui.module.css';

/** Outlines in a box of 24 by 24. */
const PATHS = {
  pin: 'M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  clock: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 7.5V12l3 2',
  tool: 'M14.5 6.5a4 4 0 0 0-5 5L4 17l3 3 5.5-5.5a4 4 0 0 0 5-5L15 12l-3-3z',
  check: 'm5 12.5 4.5 4.5L19 7.5',
  cross: 'M6 6l12 12M18 6 6 18',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  person: 'M12 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM5 20c.6-4 3.5-5.5 7-5.5s6.400 1.5 7 5.5',
  chevron: 'm6 9 6 6 6-6',
  menu: 'M4 7h16M4 12h16M4 17h16',
  flag: 'M6 21V4M6 5h11l-2.5 4 2.5 4H6',
  eye: 'M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6zM12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  inbox: 'M12 3.5V12M8.5 9 12 12.5 15.5 9M4 13v6.5h16V13h-4.5l-1 2.5h-5l-1-2.5z',
  people:
    'M9 11.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 19c.5-3.5 3-5 6-5s5.5 1.5 6 5M15.5 5.800a3 3 0 0 1 0 5.400M17.5 14.5c2 .7 3.200 2.200 3.5 4.5',
  bars: 'M4 20h16M7 16.5v-5M12 16.5V5M17 16.5V9',
  help: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM9.5 9.700a2.5 2.5 0 1 1 3.600 2.200c-.8.4-1.100.9-1.100 1.700M12 16.5h.01',
} as const;
export type IconName = keyof typeof PATHS;

/** Decoration in the colour of the text beside it. The text says what it means. */
export const Icon = ({ name }: { name: IconName }) => (
  <svg className={styles.icon} viewBox="0 0 24 24" aria-hidden="true" data-icon={name}>
    <path d={PATHS[name]} />
  </svg>
);
