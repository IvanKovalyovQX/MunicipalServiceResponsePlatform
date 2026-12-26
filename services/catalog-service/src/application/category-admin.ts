import { randomUUID } from 'node:crypto';
import type { AdminCategory, AdminDepartment, LocalizedText } from '@msrp/contracts';
import { describeError, type Clock } from '@msrp/service-kit';
import {
  changeAction,
  changeCategory,
  type Category,
  type CategoryContent,
} from '../domain/category.ts';
import { reusedNames } from '../domain/category-texts.ts';
import { deletionRefusal, type DeletionRefusal } from '../domain/deletion.ts';
import { initialRoutes, moveRoutes, type Route, type Unit } from '../domain/routes.ts';
import type { PageRequest, Refusal } from './catalog.ts';
import {
  categoryNotFound,
  cityNotFound,
  conflict,
  invalid,
  unavailable,
  versionConflict,
} from './problems.ts';

/** Who makes a change, for the audit log. */
export interface AdminCall {
  readonly staffId: string;
  readonly correlationId: string;
}
export type NewCategory = Omit<CategoryContent, 'enabled'>;
export type AuditValue = CategoryContent & { readonly routes?: readonly Route[] };
export interface AuditRecord {
  readonly actorId: string;
  readonly cityId: string;
  readonly categoryId: string;
  readonly action: 'created' | 'updated' | 'disabled' | 'enabled' | 'deleted';
  readonly before: AuditValue | null;
  readonly after: AuditValue | null;
  readonly at: Date;
}

/** One transaction that has the city for itself. */
export interface CityChange {
  /** Every category of the city. */
  categories(): Promise<Category[]>;
  department(id: string): Promise<{ readonly enabled: boolean } | null>;
  /** Of every district, active or not. */
  units(): Promise<Unit[]>;
  routes(categoryId: string): Promise<Route[]>;
  /** Behind all others in the list. */
  add(category: Category, code: string, routes: readonly Route[]): Promise<void>;
  save(category: Category): Promise<void>;
  /** Changes where existing routes lead. */
  saveRoutes(categoryId: string, routes: readonly Route[]): Promise<void>;
  remove(categoryId: string): Promise<void>;
  record(entry: AuditRecord): Promise<void>;
}

export interface CategoryStore {
  categories(cityId: string, page: PageRequest): Promise<AdminCategory[] | Refusal>;
  departments(cityId: string, page: PageRequest): Promise<AdminDepartment[] | Refusal>;
  /** Of a published city only. */
  find(id: string): Promise<Category | null>;
  /** All or nothing. Changes of one city happen one after another. */
  inCity<T>(cityId: string, work: (change: CityChange) => Promise<T>): Promise<T | Refusal>;
}

/** Throws when complaint-service gives no clear answer. */
export interface CategoryUsage {
  hasComplaints(categoryId: string): Promise<boolean>;
}

const contentOf = ({ name, examples, departmentId, enabled }: Category): CategoryContent => ({
  ...{ name, examples, departmentId, enabled },
});
export const toAdminCategory = (category: Category): AdminCategory => ({
  ...{ id: category.id, ...contentOf(category), version: category.version },
});

/** A name that stays may be in use twice already, and must not stand in the way of a change. */
function refuseReused(name: LocalizedText, others: readonly Category[], known?: LocalizedText) {
  const kept = known ? reusedNames(name, [known]) : [];
  const names = others.map((other) => other.name);
  const taken = reusedNames(name, names).filter((language) => !kept.includes(language));
  if (taken.length === 0) return;
  throw conflict(taken.map((language) => ({ field: `name.${language}`, reason: 'REUSED' })));
}

const REFUSALS: Record<DeletionRefusal, () => Error> = {
  VERSION_CONFLICT: versionConflict,
  ENABLED: () => conflict([{ field: 'status', reason: 'INVALID' }]),
  TOO_EARLY: () => conflict([{ field: 'disabledAt', reason: 'INVALID' }]),
};

/** ADM-06 and ADM-07: what a platform admin does with categories. */
export class CategoryAdmin {
  constructor(
    private readonly store: CategoryStore,
    private readonly usage: CategoryUsage,
    private readonly clock: Clock,
  ) {}

  categories = (cityId: string, page: PageRequest) => this.store.categories(cityId, page);
  departments = (cityId: string, page: PageRequest) => this.store.departments(cityId, page);

  async add(cityId: string, wanted: NewCategory, { staffId }: AdminCall): Promise<AdminCategory> {
    const added = await this.store.inCity(cityId, async (change) => {
      await this.requireDepartment(change, wanted.departmentId);
      refuseReused(wanted.name, await change.categories());
      const category: Category = {
        ...{ id: randomUUID(), cityId, ...wanted },
        ...{ enabled: true, version: 1, disabledAt: null },
      };
      const routes = initialRoutes(await change.units(), wanted.departmentId);
      await change.add(category, `added-${randomUUID()}`, routes);
      await change.record({
        ...{ actorId: staffId, cityId, categoryId: category.id, action: 'created' },
        ...{ before: null, after: contentOf(category), at: this.clock.now() },
      });
      return category;
    });
    if (typeof added !== 'string') return toAdminCategory(added);
    throw added === 'NOT_READY' ? unavailable() : cityNotFound();
  }

  async change(
    id: string,
    { version, ...wanted }: CategoryContent & { readonly version: number },
    { staffId }: AdminCall,
  ): Promise<AdminCategory> {
    const { cityId } = await this.find(id);
    const changed = await this.store.inCity(cityId, async (change) => {
      const { known, others } = await this.require(change, id, version);
      const isMoved = known.departmentId !== wanted.departmentId;
      if (isMoved) await this.requireDepartment(change, wanted.departmentId);
      refuseReused(wanted.name, others, known.name);
      const now = this.clock.now();
      const next = changeCategory(known, wanted, now);
      if (!next) return known;
      await change.save(next);
      const routes = isMoved ? await this.moveRoutes(change, known, next) : null;
      await change.record({
        ...{ actorId: staffId, cityId, categoryId: id, action: changeAction(known, next), at: now },
        before: { ...contentOf(known), ...(routes && { routes: routes.before }) },
        after: { ...contentOf(next), ...(routes && { routes: routes.after }) },
      });
      return next;
    });
    if (typeof changed !== 'string') return toAdminCategory(changed);
    throw changed === 'NOT_READY' ? unavailable() : categoryNotFound();
  }

  /** No transaction is open while complaint-service is asked (spec 5.4). */
  async delete(id: string, version: number, { staffId, correlationId }: AdminCall): Promise<void> {
    const found = await this.find(id);
    const refusal = deletionRefusal(found, version, this.clock.now());
    if (refusal) throw REFUSALS[refusal]();
    if (await this.isUsed(id, correlationId)) {
      throw conflict([{ field: 'complaints', reason: 'INVALID' }]);
    }
    const { cityId } = found;
    const deleted = await this.store.inCity(cityId, async (change) => {
      // The same version also proves that nobody enabled it in the meantime.
      const { known } = await this.require(change, id, version);
      if (known.enabled) throw versionConflict();
      const routes = await change.routes(id);
      await change.remove(id);
      await change.record({
        ...{ actorId: staffId, cityId, categoryId: id, action: 'deleted', at: this.clock.now() },
        ...{ before: { ...contentOf(known), routes }, after: null },
      });
      return true;
    });
    if (deleted === true) return;
    throw deleted === 'NOT_READY' ? unavailable() : categoryNotFound();
  }

  private async find(id: string): Promise<Category> {
    const found = await this.store.find(id);
    if (!found) throw categoryNotFound();
    return found;
  }

  private async require(change: CityChange, id: string, version: number) {
    const all = await change.categories();
    const known = all.find((it) => it.id === id);
    if (!known) throw categoryNotFound();
    if (known.version !== version) throw versionConflict();
    return { known, others: all.filter((it) => it.id !== id) };
  }

  private async requireDepartment(change: CityChange, id: string): Promise<void> {
    const department = await change.department(id);
    if (!department?.enabled) throw invalid('departmentId');
  }

  private async moveRoutes(change: CityChange, from: Category, to: Category) {
    const before = await change.routes(from.id);
    const after = moveRoutes(before, await change.units(), {
      ...{ from: from.departmentId, to: to.departmentId },
    });
    await change.saveRoutes(from.id, after);
    return { before, after };
  }

  private async isUsed(categoryId: string, correlationId: string): Promise<boolean> {
    try {
      return await this.usage.hasComplaints(categoryId);
    } catch (error) {
      console.error(
        JSON.stringify({
          ...{ service: 'catalog-service', level: 'error', message: 'category not deleted' },
          ...{ dependency: 'complaint-service', categoryId, correlationId },
          error: describeError(error),
        }),
      );
      throw unavailable();
    }
  }
}
