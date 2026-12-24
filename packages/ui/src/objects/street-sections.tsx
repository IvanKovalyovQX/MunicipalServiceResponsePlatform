import type { GeoObject } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { useEffect, useRef } from 'react';
import { Loaded, type Loadable } from '../app/loadable.tsx';
import { focusHeading } from '../reveal-focus.ts';
import { ObjectList, type LinkTo } from './object-list.tsx';
import styles from './objects.module.css';

export interface StreetSectionsProps {
  readonly sections: Loadable<readonly GeoObject[]>;
  readonly link: LinkTo<GeoObject>;
}

/** The sections of one street in one district. */
export function StreetSections({ sections, link }: StreetSectionsProps) {
  const { t } = useTranslation();
  return (
    <section className={styles.block}>
      <Loaded value={sections}>
        {(items) =>
          items[0] ? (
            <Sections key={items[0].id} street={items[0]} items={items} link={link} />
          ) : (
            <p role="status">{t('object.notFound')}</p>
          )
        }
      </Loaded>
    </section>
  );
}

interface SectionsProps {
  readonly street: GeoObject;
  readonly items: readonly GeoObject[];
  readonly link: LinkTo<GeoObject>;
}
function Sections({ street, items, link }: SectionsProps) {
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    // The user has just chosen this street, unless the page was opened by its address. Somebody
    // who is already typing or reading a dialog is left alone.
    if (!navigator.userActivation.hasBeenActive) return;
    if (document.querySelector('dialog[open], input:focus')) return;
    if (heading.current) focusHeading(heading.current);
  }, []);
  return (
    <>
      <h2 ref={heading} tabIndex={-1}>
        {street.title[locale]}
      </h2>
      <p>{t('object.sectionCount', { number: items.length })}</p>
      <ObjectList
        label={t('object.sections')}
        items={items}
        title={({ title }) => title[locale]}
        notes={({ detail }) => [detail?.[locale]]}
        link={link}
      />
    </>
  );
}
