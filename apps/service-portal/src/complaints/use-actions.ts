import type { StaffComplaint, StaffMe } from '@msrp/contracts';
import { DraftFiles, GIVE_UP_MS } from '@msrp/ui/complaints';
import { ApiError } from '@msrp/ui/http';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useWork, type Work } from '../work.tsx';
import {
  bodyOf,
  EMPTY,
  formsOf,
  isGone,
  refusalOf,
  refusedFields,
  versionToRepeat,
  withChosenPlace,
  withSentPlace,
  type ComplaintDraft,
  type FormAction,
  type FormDraft,
  type Refusal,
} from './action-form.ts';
import { keys, limitsOf, type ComplaintsPort } from './port.ts';

/** The result of the last action. Its number makes a repeated message a new one. */
export type Notice = { readonly id: number } & (
  | { readonly kind: 'done'; readonly action: 'take' | FormAction }
  | { readonly kind: 'refused'; readonly text: Refusal | 'alreadyTaken' }
  | { readonly kind: 'failed'; readonly error: unknown }
);
type Unnumbered<T> = T extends unknown ? Omit<T, 'id'> : never;

export interface Actions {
  readonly draft: ComplaintDraft | undefined;
  readonly notice: Notice | undefined;
  readonly isTaking: boolean;
  readonly take: () => Promise<void>;
  /** Opens the form, or closes it and keeps what is in it. */
  readonly toggle: (action: FormAction) => void;
  readonly change: (action: FormAction, change: Partial<FormDraft>) => void;
  readonly cancel: (action: FormAction) => void;
  /** `version`: the one that the person was asked about, if that was earlier. */
  readonly send: (action: FormAction, version?: number) => Promise<void>;
}

interface Options {
  readonly me: StaffMe;
  readonly id: string;
  readonly port: ComplaintsPort;
  /** As the server last described it. */
  readonly card: StaffComplaint | undefined;
}

const isSignedOut = (error: unknown) => error instanceof ApiError && error.status === 401;

/** What a person does with one complaint (PRT-02). Unfinished forms live above the pages. */
export function useActions({ me, id, port, card }: Options): Actions {
  const queryClient = useQueryClient();
  const { work, update, settle } = useWork();
  const draft = work(me.id).complaints[id];
  const [notice, setNotice] = useState<Notice>();
  const [isTaking, setTaking] = useState(false);
  const busy = useRef(false);
  const cardKey = keys.card(me.id, id);

  const show = (next: Unnumbered<Notice>) =>
    setNotice((last) => ({ ...next, id: (last?.id ?? 0) + 1 }));
  const reread = () => void queryClient.invalidateQueries({ queryKey: cardKey });
  const rereadLists = () =>
    void queryClient.invalidateQueries({ queryKey: keys.lists(me.id), refetchType: 'none' });

  const withDraft =
    (edit: (draft: ComplaintDraft) => ComplaintDraft | null) =>
    (current: Work): Work => {
      const { [id]: known, ...others } = current.complaints;
      if (!known) return current;
      const next = edit(known);
      const isEmpty = !next || (next.open === null && Object.keys(next.forms).length === 0);
      return { ...current, complaints: isEmpty ? others : { ...others, [id]: next } };
    };
  const withForm = (action: FormAction, edit: (form: FormDraft) => FormDraft) =>
    withDraft((known) => {
      const form = known.forms[action];
      return form ? { ...known, forms: { ...known.forms, [action]: edit(form) } } : known;
    });
  const withoutForm = (action: FormAction) =>
    withDraft((known) => ({
      ...known,
      open: known.open === action ? null : known.open,
      forms: Object.fromEntries(formsOf(known).filter(([name]) => name !== action)),
    }));

  const finish = (action: 'take' | FormAction, saved: Partial<StaffComplaint>) => {
    show({ kind: 'done', action });
    // What it offered is over. What it offers now comes with the card that is read again.
    if (!queryClient.getQueryState(cardKey)?.error) {
      queryClient.setQueryData<StaffComplaint>(
        cardKey,
        (known) => known && { ...known, ...saved, actions: [] },
      );
    }
    reread();
    rereadLists();
  };

  const take = async () => {
    if (busy.current || !card) return;
    busy.current = true;
    setTaking(true);
    setNotice(undefined);
    try {
      const { status, version } = await port.act(id, 'take', { version: card.version });
      finish('take', { status, version, assigned: 'ME' });
    } catch (error) {
      const refusal = refusalOf(error);
      if (!refusal && !isGone(error)) show({ kind: 'failed', error });
      else {
        // Only the complaint itself tells whose it is now.
        const now = await queryClient
          .fetchQuery({ queryKey: cardKey, queryFn: () => port.getComplaint(id), staleTime: 0 })
          .catch(() => null);
        rereadLists();
        if (now?.assigned === 'ME') show({ kind: 'done', action: 'take' });
        else if (now?.assigned === 'OTHER') show({ kind: 'refused', text: 'alreadyTaken' });
        else if (refusal) show({ kind: 'refused', text: refusal });
      }
    } finally {
      busy.current = false;
      setTaking(false);
    }
  };

  const toggle = (action: FormAction) => {
    if (!card) return;
    setNotice(undefined);
    update(me.id, (current) => {
      const known = current.complaints[id] ?? { card, open: null, forms: {} };
      const isOpen = known.open === action;
      const files =
        action === 'close'
          ? new DraftFiles(port, card.cityId, undefined, port.giveUpMs ?? GIVE_UP_MS)
          : undefined;
      const form = known.forms[action] ?? { value: EMPTY, ...(files && { files }) };
      const next = {
        card,
        open: isOpen ? null : action,
        forms: { ...known.forms, [action]: form },
      };
      return { ...current, complaints: { ...current.complaints, [id]: next } };
    });
  };

  const send = async (action: FormAction, asked?: number) => {
    const present = draft?.forms[action];
    if (busy.current || !draft || !present || present.isSending) return;
    busy.current = true;
    setNotice(undefined);
    const seen = card ?? draft.card;
    const version = present.sentVersion ?? asked ?? seen.version;
    // A repeat must say the same, also when the complaint has moved meanwhile.
    const form = action === 'transfer' ? withSentPlace(present, seen) : present;
    const files = form.files?.current() ?? [];
    settle(
      me.id,
      withForm(action, () => ({
        ...{ ...form, isSending: true, problems: undefined, error: undefined },
      })),
    );
    try {
      const body = bodyOf(action, form, seen, version);
      const saved = await port.act(id, action, body);
      settle(me.id, withoutForm(action));
      finish(action, { status: saved.status, version: saved.version });
      if (action === 'close') void queryClient.invalidateQueries({ queryKey: keys.media(me.id) });
    } catch (error) {
      const isLimit = error instanceof ApiError && error.code === 'MEDIA_LIMIT_EXCEEDED';
      const limits = isLimit
        ? await queryClient.fetchQuery(limitsOf(port, seen.cityId)).catch(() => undefined)
        : undefined;
      const problems = refusedFields(error, files, limits);
      settle(
        me.id,
        withForm(action, (known) =>
          withChosenPlace({
            ...known,
            isSending: undefined,
            sentVersion: versionToRepeat(error, version, form.sentVersion),
            // The page for signing in says that the session has ended.
            ...(problems ? { problems } : !isSignedOut(error) && { error }),
          }),
        ),
      );
      if (problems?.categoryId) {
        void queryClient.invalidateQueries({ queryKey: keys.categories(seen.cityId) });
      }
      if (problems?.reason) {
        void queryClient.invalidateQueries({ queryKey: keys.reasons(seen.cityId) });
      }
      if (!problems && (refusalOf(error) || (error instanceof ApiError && isGone(error)))) {
        reread();
        rereadLists();
      }
    } finally {
      busy.current = false;
    }
  };

  return {
    ...{ draft, notice, isTaking, take, toggle, send },
    change: (action, change) =>
      settle(
        me.id,
        withForm(action, (form) => ({ ...form, ...change })),
      ),
    cancel: (action) => settle(me.id, withoutForm(action)),
  };
}
