import type { LocalizedText, MapEffects, MapReport, MapWarning } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { Loaded, type Loadable } from '@msrp/ui/app';
import { Stack } from '@msrp/ui';
import styles from '../panel.module.css';

const useNames = () => {
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  return { t, nameOf: (name: LocalizedText) => name[locale] };
};

/** ADM-04. The districts that publishing adds, if any. */
export function NewDistricts({ report }: { readonly report: MapReport }) {
  const { t, nameOf } = useNames();
  const added = report.districts.filter(({ marks }) => marks.includes('NEW'));
  if (added.length === 0) return null;
  const districts = added.map(({ name }) => nameOf(name)).join(', ');
  return <p>{t('admin.mapUpdate.newDistricts', { districts })}</p>;
}

export interface MapEffectsViewProps {
  readonly effects: Loadable<MapEffects>;
  /** Absent when its new districts are not worth a word yet: nobody can work there. */
  readonly report?: MapReport;
}

/** ADM-04: what publishing means for the open complaints. The two kinds of figures overlap. */
export function MapEffectsView({ effects, report }: MapEffectsViewProps) {
  const { t, nameOf } = useNames();
  return (
    <Stack>
      <h2>{t('admin.mapUpdate.effects.title')}</h2>
      <Loaded
        value={effects}
        loadingText={t('admin.mapUpdate.effects.loading')}
        errorText={t('admin.mapUpdate.effects.unavailable')}
      >
        {({ openOnHidden, districts }) => (
          <Stack>
            <p>{t('admin.mapUpdate.effects.onHidden', { count: openOnHidden })}</p>
            {districts.map(({ name, openComplaints }, index) => (
              // Two districts can have one name.
              <p key={index}>
                {t('admin.mapUpdate.effects.disappearing', {
                  ...{ district: nameOf(name), count: openComplaints },
                })}
              </p>
            ))}
            {report && <NewDistricts report={report} />}
          </Stack>
        )}
      </Loaded>
    </Stack>
  );
}

/** Of every type, in the whole city. */
export const hiddenIn = ({ objects }: MapReport): number =>
  objects.reduce((sum, { hidden }) => sum + hidden, 0);

export interface MapWarningsProps {
  readonly warnings: readonly MapWarning[];
  /** All objects that publishing would hide in the city. */
  readonly hidden: number;
  /** In a dialog, whose title is a heading of level 2. */
  readonly inDialog?: boolean;
}

/** D-05: what an admin has to check before publishing. */
export function MapWarnings({ warnings, hidden, inDialog = false }: MapWarningsProps) {
  const { t, nameOf } = useNames();
  const Heading = inDialog ? 'h3' : 'h2';
  const textOf = ({ kind, type, district: place }: MapWarning) => {
    if (kind === 'FIRST_MAP') return t('admin.mapUpdate.warnings.firstMap');
    const district = place && nameOf(place);
    if (kind === 'DISTRICT_DISAPPEARS')
      return t('admin.mapUpdate.warnings.disappears', { district });
    if (kind === 'FOLLOWS_OSM') {
      return t('admin.mapUpdate.warnings.followsOsm', { district, count: hidden });
    }
    const many = { district, type: type && t(`admin.mapUpdate.warnings.types.${type}`) };
    return t(`admin.mapUpdate.warnings.${place ? 'manyInDistrict' : 'manyInCity'}`, many);
  };
  if (warnings.length === 0) return null;
  return (
    <Stack>
      <Heading>{t('admin.mapUpdate.warnings.title')}</Heading>
      {/* The role by name: Safari takes it away from a list without markers. */}
      <ul role="list" className={styles.names}>
        {warnings.map((warning, index) => (
          <li key={index}>{textOf(warning)}</li>
        ))}
      </ul>
    </Stack>
  );
}
