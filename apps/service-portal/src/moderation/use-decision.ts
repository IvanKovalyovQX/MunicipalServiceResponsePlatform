import type { StaffComplaint, StaffMe } from '@msrp/contracts';
import { ApiError } from '@msrp/ui/http';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { isGone } from '../complaints/action-form.ts';
import { keys, type ComplaintsPort } from '../complaints/port.ts';
import { useWork, type Work } from '../work.tsx';
import {
  CHOICES,
  decisionBody,
  decisionRefusal,
  findDecisionProblems,
  itemsOf,
  NO_DECISION,
  type Choice,
  type DecisionDraft,
} from './decision.ts';

export interface Decision {
  readonly draft: DecisionDraft;
  /** Counts the saved decisions, so that a repeated message is a new one. */
  readonly saved: number;
  readonly choose: (choices: Readonly<Record<string, Choice>>) => void;
  readonly comment: (text: string) => void;
  readonly send: () => Promise<void>;
  readonly drop: () => void;
}
interface Options {
  readonly me: StaffMe;
  readonly id: string;
  readonly port: ComplaintsPort;
}

/** The decision of a portal admin about one complaint. Unfinished ones live above the pages. */
export function useDecision({ me, id, port }: Options): Decision {
  const queryClient = useQueryClient();
  const { work, update, settle } = useWork();
  const draft = work(me.id).decisions[id] ?? NO_DECISION;
  const [saved, setSaved] = useState(0);
  const busy = useRef(false);
  const cardKey = keys.card(me.id, id);

  const withDraft =
    (edit: (draft: DecisionDraft) => DecisionDraft | null) =>
    (current: Work): Work => {
      const { [id]: known, ...others } = current.decisions;
      const next = edit(known ?? NO_DECISION);
      return { ...current, decisions: next ? { ...others, [id]: next } : others };
    };
  const change = (part: Partial<DecisionDraft>) => {
    setSaved(0);
    // What is sent next is something else, so it is no longer a repeat.
    update(
      me.id,
      withDraft((known) => ({ ...known, ...part, unconfirmed: undefined })),
    );
  };
  const drop = () =>
    settle(
      me.id,
      withDraft(() => null),
    );
  const reread = () => {
    void queryClient.invalidateQueries({ queryKey: keys.moderation(me.id), refetchType: 'none' });
    void queryClient.invalidateQueries({ queryKey: cardKey });
  };

  const send = async () => {
    const card = queryClient.getQueryData<StaffComplaint>(cardKey);
    if (busy.current || draft.isSending) return;
    let body = draft.unconfirmed;
    if (!body) {
      if (!card) return;
      const items = itemsOf(card, draft);
      const problems = findDecisionProblems(items, draft.comment);
      if (problems) {
        setSaved(0);
        update(
          me.id,
          withDraft((known) => ({ ...known, problems, error: undefined })),
        );
        return;
      }
      body = decisionBody(items, draft.comment, card.moderationVersion);
    }
    const isRepeat = draft.unconfirmed !== undefined;
    setSaved(0);
    busy.current = true;
    update(
      me.id,
      withDraft((known) => ({
        ...{ ...known, isSending: true, problems: undefined, error: undefined },
      })),
    );
    try {
      await port.moderate(id, body);
      // The present state first, so that the message and the page say the same.
      await queryClient
        .fetchQuery({ queryKey: cardKey, queryFn: () => port.getComplaint(id), staleTime: 0 })
        .catch(() => undefined);
      drop();
      setSaved((count) => count + 1);
      reread();
    } catch (error) {
      const refusal = decisionRefusal(error);
      const isSignedOut = error instanceof ApiError && error.status === 401;
      const isAboutComment =
        error instanceof ApiError && error.errors.some(({ field }) => field === 'comment');
      settle(
        me.id,
        withDraft((known) => ({
          ...{ ...known, isSending: undefined },
          // An answer from before the complaint says nothing about an earlier attempt.
          unconfirmed:
            refusal === 'unconfirmed' || isSignedOut || (isRepeat && isGone(error))
              ? body
              : undefined,
          ...(isAboutComment
            ? { problems: { missing: [], comment: 'invalid' as const } }
            : !isSignedOut && { error }),
        })),
      );
      if ((refusal && refusal !== 'unconfirmed') || isGone(error)) reread();
    } finally {
      busy.current = false;
    }
  };

  return {
    ...{ draft, saved, send, drop },
    choose: (choices) => change({ choices: { ...draft.choices, ...choices } }),
    comment: (comment) => change({ comment }),
  };
}

export const isChoice = (value: string): value is Choice =>
  (CHOICES as readonly string[]).includes(value);
