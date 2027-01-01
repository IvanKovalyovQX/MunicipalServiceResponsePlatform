import type { CitySettings } from '@msrp/contracts';
import { useTranslation } from '@msrp/i18n';
import { NoticePlace } from '@msrp/ui';
import { Loaded, toLoadable } from '@msrp/ui/app';
import { ApiError } from '@msrp/ui/http';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import type { AdminApi } from './api.ts';
import {
  CityLinks,
  CityNotReady,
  CityPage,
  hasStatus,
  type CityPageProps,
  type ShownCity,
} from './city-page.tsx';
import { goToHeading } from './go-to-heading.ts';
import { PanelPage } from './panel-page.tsx';
import { SettingsForm } from './screens/settings-form.tsx';
import { ADMIN } from './session.ts';

export type SettingsApi = Pick<AdminApi, 'getSettings' | 'changeSettings'>;
export interface SettingsPageProps extends CityPageProps {
  readonly api: SettingsApi;
}

/** ADM-08: the deadline, the reopening window and the limits of a city. */
export const SettingsPage = ({ api, ...page }: SettingsPageProps) => (
  <CityPage {...page} help="settings">
    {(city) => <CitySettingsPage {...city} person={page.person} api={api} />}
  </CityPage>
);

function CitySettingsPage(props: ShownCity & Pick<SettingsPageProps, 'person' | 'api'>) {
  const { person, cityId, cityName, isNotOpen, api } = props;
  const { t } = useTranslation();
  const client = useQueryClient();
  const queryKey = [ADMIN, 'settings', cityId];
  const settings = useQuery({
    queryKey,
    queryFn: ({ signal }) => api.getSettings(cityId, signal),
    // The form keeps what it is filled with, so it must not start with an old reading.
    gcTime: 0,
  });
  /** How often the used button has disappeared. The focus then goes to the heading. */
  const [ended, setEnded] = useState(0);
  const [outcome, setOutcome] = useState<'saved' | 'changed'>();
  const [isGone, setIsGone] = useState(false);
  const isUnknown = isGone || hasStatus(settings.error, 404);
  useEffect(() => {
    if (ended > 0 || isUnknown) goToHeading();
  }, [ended, isUnknown]);

  /** Fills a new form with the values that are stored now. */
  const finish = (next: 'saved' | 'changed') => {
    void client.resetQueries({ queryKey });
    setOutcome(next);
    setEnded((count) => count + 1);
  };
  /** Rejects when the form can show what is wrong. */
  const save = async (seen: CitySettings, wanted: CitySettings) => {
    try {
      await api.changeSettings(cityId, { seen, wanted });
      finish('saved');
    } catch (failure) {
      if (failure instanceof ApiError && failure.code === 'VERSION_CONFLICT') finish('changed');
      else if (hasStatus(failure, 404)) setIsGone(true);
      else throw failure;
    }
  };

  if (isUnknown) {
    return (
      <CityNotReady
        isRefused
        person={person}
        cityName={cityName}
        onAgain={() => setIsGone(false)}
      />
    );
  }
  const loadable = toLoadable({
    ...{ data: settings.data, error: settings.error },
    refetch: () => {
      setOutcome(undefined);
      setEnded((count) => count + 1);
      return settings.refetch();
    },
  });
  return (
    <PanelPage
      title={t('admin.settings.title', { city: cityName })}
      person={person}
      help="settings"
    >
      <CityLinks cityId={cityId} cityName={cityName} isNotOpen={isNotOpen} />
      <NoticePlace
        notice={
          outcome && {
            ...{ id: ended, kind: outcome === 'saved' ? 'success' : 'error' },
            children: t(`admin.settings.${outcome}`, { city: cityName }),
          }
        }
      />
      <Loaded value={loadable}>
        {(stored) => (
          <SettingsForm
            key={ended}
            stored={stored}
            onStart={() => setOutcome(undefined)}
            onSave={save}
          />
        )}
      </Loaded>
    </PanelPage>
  );
}
