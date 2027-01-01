import styles from './ui.module.css';

const LANGUAGES = [
  { code: 'uk', short: 'УК', name: 'Українська' },
  { code: 'en', short: 'EN', name: 'English' },
] as const;
export type LanguageCode = (typeof LANGUAGES)[number]['code'];

/** In the language itself: to be shown with its `lang`. */
export const LANGUAGE_NAMES: readonly { readonly code: LanguageCode; readonly name: string }[] =
  LANGUAGES;

export interface LanguageSwitchProps {
  readonly label: string;
  readonly value: LanguageCode;
  readonly onChange: (language: LanguageCode) => void;
}

/** Language names are not translated, so people can always find their own. */
export function LanguageSwitch({ label, value, onChange }: LanguageSwitchProps) {
  return (
    <fieldset className={styles.languages} aria-label={label}>
      {LANGUAGES.map(({ code, short, name }) => (
        <button
          key={code}
          type="button"
          lang={code}
          className={styles.language}
          aria-label={`${short} – ${name}`}
          aria-pressed={code === value}
          onClick={() => onChange(code)}
        >
          {short}
        </button>
      ))}
    </fieldset>
  );
}
