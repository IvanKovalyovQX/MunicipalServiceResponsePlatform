import type { GeoObject } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import type { ReactNode } from 'react';
import { Loaded, type Loadable } from '../app/loadable.tsx';
import { Dialog } from '../dialog.tsx';
import form from '../form.module.css';
import { ApiError } from '../http.ts';
import { Details } from '../layout.tsx';
import { StateMessage } from '../state-message.tsx';
import { ObjectList, type LinkTo } from './object-list.tsx';
import styles from './objects.module.css';

export interface ObjectWindowProps {
  readonly object: Loadable<GeoObject>;
  readonly nearby: Loadable<readonly GeoObject[]>;
  readonly nearbyLink: LinkTo<GeoObject>;
  /** The main action: leads to the form of a complaint. Only an object on the map has it. */
  readonly submitLink?: ReactNode;
  /** For guests: a link that leads to signing in and back. */
  readonly signIn?: ReactNode;
  /** What was reported about the object. Shown also when it is no longer on the map. */
  readonly complaints?: ReactNode;
  readonly onClose: () => void;
}

const isMissing = (error: unknown) =>
  error instanceof ApiError && (error.status === 404 || error.status === 400);

/** An object of the map: what it is, where it is and what is around it. */
export function ObjectWindow(props: ObjectWindowProps) {
  const { object, nearby, nearbyLink, submitLink, signIn, complaints, onClose } = props;
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const data = object.status === 'ready' ? object.data : null;
  const shown = data?.status === 'ACTIVE' ? data : null;

  let message = '';
  if (object.status === 'loading') message = t('object.loading');
  else if (data && !shown) message = t('object.hidden');
  let nearbyMessage = '';
  if (nearby.status === 'loading') nearbyMessage = t('object.nearbyLoading');
  else if (nearby.status === 'ready' && nearby.data.length === 0)
    nearbyMessage = t('object.nearbyNone');

  return (
    <Dialog
      beside="strip"
      title={data?.title[locale] ?? t('object.untitled')}
      closeLabel={t('common.close')}
      onClose={onClose}
    >
      <Status text={message} />
      {object.status === 'error' && <Unavailable error={object.error} retry={object.retry} />}
      {shown?.detail && <p>{shown.detail[locale]}</p>}
      {shown && (
        <Details
          inline
          items={[
            { term: t('object.type'), value: t(`object.types.${shown.type}`) },
            { term: t('object.district'), value: shown.districtName[locale] },
          ]}
        />
      )}
      {shown && (submitLink || signIn) && (
        <div className={styles.block}>
          {submitLink}
          {signIn}
        </div>
      )}
      {data && complaints}
      {shown && (
        <section className={form.sections}>
          <h3>{t('object.nearby')}</h3>
          <Status text={nearbyMessage} />
          {!nearbyMessage && (
            <Loaded value={nearby}>
              {(items) => (
                <ObjectList
                  label={t('object.nearby')}
                  items={items}
                  title={({ title }) => title[locale]}
                  notes={({ type, detail }) => [t(`object.types.${type}`), detail?.[locale]]}
                  link={nearbyLink}
                />
              )}
            </Loaded>
          )}
        </section>
      )}
    </Dialog>
  );
}

/** Always present, so that screen readers notice every change of the text. */
const Status = ({ text }: { text: string }) => (
  <div role="status" className={styles.status}>
    {text && <p>{text}</p>}
  </div>
);

function Unavailable({ error, retry }: { error: unknown; retry: () => void }) {
  const { t } = useTranslation();
  if (isMissing(error)) return <p role="alert">{t('object.notFound')}</p>;
  const action = { label: t('state.retry'), onClick: retry };
  return <StateMessage kind="error" text={t('state.error')} action={action} />;
}
