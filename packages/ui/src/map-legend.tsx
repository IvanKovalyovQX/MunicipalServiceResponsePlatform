import styles from './ui.module.css';

export interface MapLegendProps {
  readonly label: string;
  readonly items: readonly { readonly colour: string; readonly text: string }[];
}

export function MapLegend({ label, items }: MapLegendProps) {
  return (
    <ul className={styles.legend} aria-label={label}>
      {items.map(({ colour, text }) => (
        <li key={text}>
          <span className={styles.swatch} style={{ background: colour }} />
          {text}
        </li>
      ))}
    </ul>
  );
}
