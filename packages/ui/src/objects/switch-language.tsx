import { useTranslation } from '@msrp/i18n';

/** For stories only: changes the language as the header of a page does. */
export function SwitchLanguage() {
  const { i18n } = useTranslation();
  const other = i18n.language === 'uk' ? 'en' : 'uk';
  return (
    <button type="button" data-helper onClick={() => void i18n.changeLanguage(other)}>
      {other}
    </button>
  );
}
