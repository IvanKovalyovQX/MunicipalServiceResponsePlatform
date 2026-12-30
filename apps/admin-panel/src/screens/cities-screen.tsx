import type { City } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { Block, LinkList, StateMessage } from '@msrp/ui';
import { Loaded, type Loadable } from '@msrp/ui/app';
import { Link } from 'react-router';
import { PanelPage, type PersonActions } from '../panel-page.tsx';

export interface CitiesScreenProps {
  readonly person: PersonActions;
  readonly cities: Loadable<readonly City[]>;
}

export function CitiesScreen({ person, cities }: CitiesScreenProps) {
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const byName = (a: City, b: City) => a.name[locale].localeCompare(b.name[locale], locale);
  return (
    <PanelPage title={t('cities')} person={person}>
      <Loaded value={cities}>
        {(list) =>
          list.length === 0 ? (
            <StateMessage kind="empty" text={t('admin.noCities')} />
          ) : (
            <Block>
              <LinkList
                label={t('cities')}
                items={list.toSorted(byName).map(({ id, name }) => ({
                  id,
                  link: <Link to={`/cities/${id}`}>{name[locale]}</Link>,
                }))}
              />
            </Block>
          )
        }
      </Loaded>
    </PanelPage>
  );
}
