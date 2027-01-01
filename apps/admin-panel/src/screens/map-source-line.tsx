import type { MapSource } from '@msrp/contracts';
import { useTranslation } from '@msrp/i18n';

/** ADM-01: where the map of a city comes from, when it cannot be changed here. */
export function MapSourceLine({ source }: { readonly source: MapSource }) {
  const { t } = useTranslation();
  // As text: these are names of things, without separators between thousands.
  const values = { relation: String(source.relationId), level: String(source.districtLevel) };
  return <p>{t('admin.mapUpdate.source', values)}</p>;
}
