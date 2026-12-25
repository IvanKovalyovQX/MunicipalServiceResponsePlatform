import type { Unit } from '@msrp/contracts';
import { expect } from '@playwright/test';
import { complaintRows } from '../fixtures/complaints.ts';
import { choices, resolved } from '../fixtures/moderation.ts';
import { CITY_A, CITY_B, signedInResident, unitsOf } from '../fixtures/people.ts';
import { done, evidence, placeOf, UNKNOWN, versionOf, waiting } from '../fixtures/staff-work.ts';
import type { Visitor } from '../fixtures/visitor.ts';
import type { WorkTarget } from './matrix.ts';

/** A resident may submit ten a day. */
const MOST = 9;
interface Workers {
  /** In the first unit of the city. */
  executor(): Promise<Visitor>;
  /** In the first two. */
  colleague(): Promise<Visitor>;
}

/** Makes the complaints of the matrix, as few as the refusals allow. */
export class WorkPlace {
  private readonly shared = new Map<WorkTarget, Promise<string>>();
  private author: Promise<Visitor> | undefined;
  private left = 0;
  private file: string | undefined;

  constructor(private readonly people: Workers) {}

  /** One that will be changed must be new. */
  complaint(target: WorkTarget, isUsed: boolean): Promise<string> {
    if (target === 'unknown work') return Promise.resolve(UNKNOWN);
    const known = this.shared.get(target);
    if (known && !isUsed) return known;
    const made = this.make(target);
    if (!isUsed) this.shared.set(target, made);
    return made;
  }

  /** The body of an action, with what only a real complaint can tell. */
  async bodyOf(path: string, id: string, body: object | undefined, isUsed: boolean) {
    const version = id === UNKNOWN ? 1 : await versionOf(id);
    if (path.endsWith('/moderation')) {
      const files = isUsed ? choices(await readyFiles(id)) : [];
      return { moderationVersion: 0, files, ...body };
    }
    if (path.endsWith('/transfer')) {
      const unit = await this.unit(CITY_A, 1);
      const { categoryId } = await placeOf(unit);
      // A third unit, so that it is a change for every complaint of the matrix.
      return { version, categoryId, districtId: await this.otherDistrict(), ...body };
    }
    if (path.endsWith('/close')) {
      if (isUsed) this.file = await evidence({ visitor: await this.people.executor() });
      return { version, evidenceMediaIds: [isUsed ? this.file : UNKNOWN], ...body };
    }
    return { version, ...body };
  }

  /** Of this resident, resolved by the executor. */
  async closed(author: Visitor): Promise<string> {
    const id = await waiting(author, await this.unit(CITY_A, 0));
    await resolved({ visitor: await this.people.executor() }, id);
    return id;
  }
  /** Of somebody else, rejected after this resident had joined it. */
  async followed(follower: Visitor): Promise<string> {
    const id = await waiting(await this.resident(), await this.unit(CITY_A, 0));
    await follower.call('PUT', `/complaints/${id}/subscription`, undefined, 204);
    const executor = { visitor: await this.people.executor() };
    await done(executor, id, 'reject', { reason: 'DUPLICATE', comment: 'Known already' });
    return id;
  }

  private async make(target: WorkTarget): Promise<string> {
    const isElsewhere = target === 'work of another city';
    const unit = await this.unit(
      isElsewhere ? CITY_B : CITY_A,
      target === 'work of another unit' ? 1 : 0,
    );
    const id = await waiting(await this.resident(), unit);
    if (target === 'own work') await done({ visitor: await this.people.executor() }, id, 'take');
    // In progress, so that a portal admin can return it too.
    if (target === 'work of a colleague' || target === 'work of another unit') {
      await done({ visitor: await this.people.colleague() }, id, 'take');
    }
    return id;
  }

  private resident(): Promise<Visitor> {
    if (!this.author || this.left === 0) {
      this.author = signedInResident().then((person) => person.visitor);
      this.left = MOST;
    }
    this.left--;
    return this.author;
  }

  private async unit(cityId: string, index: number): Promise<Unit> {
    const unit = (await unitsOf(cityId))[index];
    if (!unit) throw new Error('No such unit');
    return unit;
  }
  private async otherDistrict(): Promise<string> {
    const units = await unitsOf(CITY_A);
    const other = units.find(({ districtId }) => districtId !== units[0]?.districtId);
    if (!other) throw new Error('One district only');
    return other.districtId;
  }
}

/** Nothing can be decided before all of them are processed. */
async function readyFiles(id: string): Promise<string[]> {
  const read = () =>
    complaintRows<{ media_id: string; status: string }>(
      'SELECT media_id, status FROM complaint_media WHERE complaint_id = $1',
      [id],
    );
  const isReady = async () => (await read()).every(({ status }) => status === 'READY');
  await expect.poll(isReady, { timeout: 60_000 }).toBe(true);
  return (await read()).map(({ media_id }) => media_id);
}
