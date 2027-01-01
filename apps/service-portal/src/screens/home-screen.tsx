import type { Locale, StaffMe } from '@msrp/contracts';
import { useTranslation } from '@msrp/i18n';
import { Actions, Block, Button, Details } from '@msrp/ui';
import { Form, useForm } from '@msrp/ui/app';
import { useCityText } from '../city-text.ts';
import { PortalPage } from '../portal-page.tsx';
import { UnitLines } from '../unit-lines.tsx';

export interface HomeScreenProps {
  readonly me: StaffMe;
  readonly onLanguage: (locale: Locale) => void;
  readonly onSignOut: () => Promise<void>;
}

export function HomeScreen({ me, onLanguage, onSignOut }: HomeScreenProps) {
  const { t } = useTranslation();
  const cityText = useCityText();
  const form = useForm<never>([]);
  return (
    <PortalPage me={me} onLanguage={onLanguage} title={t('portal.home.title')}>
      <Block>
        <Details
          items={[
            { term: t('portal.field.name'), value: me.name },
            { term: t('portal.field.role'), value: t(`portal.roles.${me.role}`) },
            ...(me.city ? [{ term: t('portal.field.city'), value: cityText(me.city) }] : []),
            ...(me.units.length > 0
              ? [{ term: t('portal.field.units'), value: <UnitLines units={me.units} /> }]
              : []),
          ]}
        />
      </Block>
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
    <PortalPage me={me} onLanguage={onLanguage} title={t('portal.noAccess.title')}>
      <p>{t('portal.noAccess.text')}</p>
    </PortalPage>
  );
}
