import type { Category, SimilarComplaint, UnattachedMedia } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { useState } from 'react';
import { fn, screen, userEvent, within } from 'storybook/test';
import type { Loadable } from '../app/loadable.tsx';
import { Dialog } from '../dialog.tsx';
import { house, languageOf, type Language } from '../objects/story-data.ts';
import { ComplaintForm } from './complaint-form.tsx';
import type { DraftFile } from './draft-files.ts';
import type { ReportValue } from './form-problem.ts';
import { SimilarComplaints } from './joining.tsx';
import {
  closedCategory,
  draftFile,
  lights,
  limits,
  page,
  ready,
  roads,
  small,
  TYPED,
} from './story-data.ts';

/** The form with a caller that keeps what is typed. For stories only. */
let language: Language;
export const t = (...args: Parameters<Language['t']>) => language.t(...args);
export const locale = () => language.locale;
const done = () => Promise.resolve();
export const onSubmit = fn<(ids: string[]) => Promise<void>>(done);
export const onRemoveEarlier = fn<(item: UnattachedMedia) => Promise<unknown>>(done);
export const onChange = fn<(item: SimilarComplaint, subscribed: boolean) => Promise<unknown>>(done);

export interface Args {
  readonly categories: readonly Category[];
  readonly value: ReportValue;
  readonly files: readonly DraftFile[];
  readonly earlier: Loadable<readonly UnattachedMedia[]>;
  readonly similar?: readonly SimilarComplaint[];
}
export const goodPhoto = draftFile('good.jpg', { status: 'READY', preview: small });

export function Report(args: Args) {
  const { t: translate, i18n } = useTranslation();
  const [value, setValue] = useState(args.value);
  const [files, setFiles] = useState(args.files);
  const [known, setKnown] = useState(args.similar);
  return (
    <Dialog
      beside="screen"
      title={translate('report.title')}
      closeLabel={translate('common.close')}
      onClose={() => undefined}
    >
      <p data-testid="object">{house.title[toLocale(i18n.language)]}</p>
      <ComplaintForm
        {...{ value, files, limits, onSubmit }}
        categories={args.categories}
        onReadLimits={() => Promise.resolve(limits)}
        cityId="city"
        timeZone="Europe/Kyiv"
        onChange={(change) => setValue({ ...value, ...change })}
        onAddFiles={(added) =>
          setFiles([
            ...files,
            ...added.map(({ file, kind }) =>
              draftFile(file.name, { status: 'UPLOADING', percent: 0 }, kind),
            ),
          ])
        }
        onRemoveFile={(key) => setFiles(files.filter((file) => file.key !== key))}
        onRetryFile={(key) =>
          setFiles(
            files.map((file) => (file.key === key ? { ...file, state: goodPhoto.state } : file)),
          )
        }
        earlier={args.earlier}
        onAddEarlier={({ id }) => setFiles([...files, { ...goodPhoto, key: id, id, name: null }])}
        onRemoveEarlier={onRemoveEarlier}
        similar={
          known &&
          value.categoryId === roads.id && (
            <SimilarComplaints
              value={ready(page(known))}
              onChange={async (item, subscribed) => {
                await onChange(item, subscribed);
                setKnown(known.map((it) => (it.id === item.id ? { ...it, subscribed } : it)));
              }}
            />
          )
        }
        signIn={<a href="#sign-in">{translate('auth.signIn')}</a>}
        mine={<a href="#mine">{translate('complaint.mine')}</a>}
      />
    </Dialog>
  );
}

export const EMPTY = { value: { categoryId: '', description: '' }, files: [] };
export const filled = { categoryId: roads.id, description: TYPED };
export const args: Args = {
  categories: [roads, lights, closedCategory],
  value: filled,
  files: [goodPhoto],
  earlier: ready([]),
};
export function prepare({ globals }: { globals: Record<string, unknown> }) {
  language = languageOf(globals);
  for (const mock of [onSubmit, onRemoveEarlier, onChange]) mock.mockReset();
  onSubmit.mockImplementation(done);
  onRemoveEarlier.mockImplementation(done);
  onChange.mockImplementation(done);
}

export const dialog = () => within(screen.getByRole('dialog'));
export const press = (name: string) => userEvent.click(dialog().getByRole('button', { name }));
export const send = () => press(t('report.send'));
export const picker = () => dialog().getByLabelText<HTMLInputElement>(t('report.choose'));
export const list = (name: string) => within(dialog().getByRole('list', { name }));

/** stage1-look-object AC-NFR-03: phones, one on its side, a tablet, computers, and one at 200%. */
export const WINDOWS = [
  [320, 568],
  [320, 256],
  [360, 640],
  [740, 360],
  [768, 1024],
  [1280, 800],
  [640, 400],
] as const;
