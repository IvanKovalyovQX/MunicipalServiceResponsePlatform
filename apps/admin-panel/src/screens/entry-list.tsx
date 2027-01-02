import type { LocalizedText } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { Actions, Badge, Button, buttonClass, DataList, Details } from '@msrp/ui';
import { useRef, type ReactNode } from 'react';
import { Link } from 'react-router';
import styles from '../panel.module.css';

export type EntryAction = 'edit' | 'disable' | 'enable' | 'delete';
/** A city is opened once, before it can be disabled and enabled. */
type ShownAction = EntryAction | 'open';

interface Entry {
  readonly id: string;
  readonly name: LocalizedText;
}
export interface Fact<T> {
  /** The header of its column, and its label on a card. */
  readonly label: string;
  readonly width?: string;
  /** Nothing while it is not known. */
  readonly of: (item: T) => ReactNode;
}
export interface EntryListProps<T extends Entry, A extends ShownAction> {
  readonly label: string;
  /** The header of the column with the names. */
  readonly nameLabel: string;
  readonly facts: readonly Fact<T>[];
  readonly items: readonly T[];
  readonly actions: (item: T) => readonly A[];
  /** The entry that is being enabled, which has no window. */
  readonly enabling?: string;
  /** Where the name of an entry leads, if it leads anywhere. */
  readonly linkOf?: (item: T) => string | undefined;
  /** Pages about the entry beside its buttons. One without an address is not offered. */
  readonly pages?: readonly {
    readonly text: string;
    readonly to: (item: T) => string | undefined;
  }[];
  readonly onAction: (action: A, item: T) => void;
}

/** Two buttons beside each other, in both languages. */
const ACTIONS_WIDTH = '17.5rem';
/** For the column of `StateBadge`. */
export const STATE_WIDTH = '10rem';

export interface StateBadgeProps {
  readonly enabled: boolean;
  /** Where the general word does not fit: in Ukrainian it follows the gender. */
  readonly text?: string;
}

export function StateBadge({ enabled, text }: StateBadgeProps) {
  const { t } = useTranslation();
  return (
    <span>
      <Badge tone={enabled ? 'resolved' : 'neutral'} icon={enabled ? 'check' : 'cross'}>
        {text ?? t(enabled ? 'admin.enabled' : 'admin.disabled')}
      </Badge>
    </span>
  );
}

/** What a city has of one kind, with the same facts and buttons as a table and as cards. */
export function EntryList<T extends Entry, A extends ShownAction>(props: EntryListProps<T, A>) {
  const { label, nameLabel, facts, items, actions, enabling, linkOf, pages = [], onAction } = props;
  const { t, i18n } = useTranslation();
  const place = useRef<HTMLDivElement>(null);
  const textOf = (action: ShownAction) =>
    t(action === 'open' ? 'admin.newCity.open' : `admin.${action}`);
  const nameOf = ({ name }: T) => name[toLocale(i18n.language)];
  const shownName = (item: T) => {
    const to = linkOf?.(item);
    return to ? <Link to={to}>{nameOf(item)}</Link> : nameOf(item);
  };
  const buttons = (item: T) => (
    <div className={styles.actions} data-actions={item.id}>
      <Actions>
        {actions(item).map((action) => (
          <Button
            key={action}
            variant="secondary"
            fullName={`${textOf(action)}: ${nameOf(item)}`}
            pending={action === 'enable' && enabling === item.id}
            onClick={() => onAction(action, item)}
          >
            {textOf(action)}
          </Button>
        ))}
        {pages.map(({ text, to }) => {
          const address = to(item);
          return (
            address && (
              <Link
                key={text}
                className={buttonClass('secondary')}
                to={address}
                aria-label={`${text}: ${nameOf(item)}`}
              >
                {text}
              </Link>
            )
          );
        })}
      </Actions>
    </div>
  );
  return (
    <DataList
      place={place}
      label={label}
      columns={[nameLabel, ...facts.map((fact) => fact.label), t('table.actions')]}
      widths={[undefined, ...facts.map(({ width }) => width), ACTIONS_WIDTH]}
      items={items}
      cells={(item) => [
        <span key="name" className={styles.name}>
          {shownName(item)}
        </span>,
        ...facts.map(({ of }) => of(item)),
        buttons(item),
      ]}
      card={(item) => (
        <div className={styles.entry}>
          <h2>{shownName(item)}</h2>
          <Details
            items={facts.flatMap((fact) => {
              const value = fact.of(item);
              return value ? [{ term: fact.label, value }] : [];
            })}
          />
          {buttons(item)}
        </div>
      )}
    />
  );
}
