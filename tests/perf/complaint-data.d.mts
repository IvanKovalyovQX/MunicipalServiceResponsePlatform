import type pg from 'pg';

export interface Place {
  readonly city: { readonly id: string; readonly timezone: string };
  readonly districtId: string;
  readonly objectId: string;
  readonly snapshot: object;
}
export interface Wish {
  readonly number: number;
  readonly authorId: string;
  readonly place: Place;
  readonly category: { readonly id: string };
  readonly status: 'OPEN' | 'IN_PROGRESS' | 'CLOSED' | 'REJECTED';
  readonly createdAt: number;
  readonly staffId?: string | undefined;
  readonly unitId?: string | null;
  readonly isOverdue?: boolean;
}
export interface Built {
  readonly complaint: { readonly id: string; readonly isPriority: boolean };
  readonly log: readonly object[];
  readonly files: readonly object[];
}
export function env(name: string): string;
export function build(wish: Wish): Built;
export function save(client: pg.Client, built: readonly Built[]): Promise<void>;
export function readyFiles(
  client: pg.Client,
  cityId: string,
  owners: readonly string[],
  kinds: readonly ('PHOTO' | 'VIDEO')[],
  ownerType?: 'RESIDENT' | 'STAFF',
): Promise<Map<string, { readonly id: string }[]>>;
