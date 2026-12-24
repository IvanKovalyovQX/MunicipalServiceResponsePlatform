import type { Locale, StaffMe } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { Actions, Button, Details } from '@msrp/ui';
import { Form, useForm } from '@msrp/ui/app';
import { PortalPage } from '../portal-page.tsx';

export interface HomeScreenProps {
  readonly me: StaffMe;
  readonly onLanguage: (locale: Locale) => void;
  readonly onSignOut: () => Promise<void>;
}

export function HomeScreen({ me, onLanguage, onSignOut }: HomeScreenProps) {
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const form = useForm<never>([]);
  return (
    <PortalPage role={me.role} onLanguage={onLanguage} title={t('portal.home.title')}>
      <Details
        items={[
          { term: t('portal.field.name'), value: me.name },
          { term: t('portal.field.role'), value: t(`portal.roles.${me.role}`) },
          ...(me.city ? [{ term: t('portal.field.city'), value: me.city.name[locale] }] : []),
          ...(me.units.length > 0
            ? [
                {
                  term: t('portal.field.units'),
                  value: (
                    <ul>
                      {me.units.map(({ id, name }) => (
                        <li key={id}>{name[locale]}</li>
                      ))}
                    </ul>
                  ),
                },
              ]
            : []),
        ]}
      />
      <Form form={form} onSubmit={() => void form.submit({}, onSignOut)}>
        <Actions>
          <Button type="submit" variant="secondary" pending={form.pending}>
            {t('auth.signOut')}
          </Button>
        </Actions>
      </Form>
    </PortalPage>
  );
}

/** For a section that the role cannot open. */
export function NoAccessScreen({ me, onLanguage }: Omit<HomeScreenProps, 'onSignOut'>) {
  const { t } = useTranslation();
  return (
    <PortalPage role={me.role} onLanguage={onLanguage} title={t('portal.noAccess.title')}>
      <p>{t('portal.noAccess.text')}</p>
    </PortalPage>
  );
}
