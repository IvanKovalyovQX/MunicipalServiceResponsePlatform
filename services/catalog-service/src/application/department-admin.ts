import { randomUUID } from 'node:crypto';
import type { AdminDepartment, LocalizedText } from '@msrp/contracts';
import type { Clock } from '@msrp/service-kit';
import { reusedNames } from '../domain/category-texts.ts';
import {
  closingRefusal,
  renameDepartment,
  unitsOf,
  type Department,
  type DepartmentRefusal,
  type DepartmentUnit,
  type DepartmentUse,
} from '../domain/department.ts';
import type { PageRequest, Refusal } from './catalog.ts';
import type { AdminCall } from './category-admin.ts';
import {
  cityNotFound,
  conflict,
  departmentNotFound,
  refuseReused,
  unavailable,
  versionConflict,
} from './problems.ts';

export interface DepartmentRecord {
  readonly actorId: string;
  readonly cityId: string;
  readonly departmentId: string;
  readonly action: 'created' | 'updated' | 'deleted';
  readonly before: DepartmentValue | null;
  readonly after: DepartmentValue | null;
  readonly at: Date;
}
interface DepartmentValue {
  readonly name: LocalizedText;
  readonly units?: readonly DepartmentUnit[];
}

/** One transaction that has the city for itself. */
export interface DepartmentChange {
  /** Those of the city that are not deleted. */
  departments(): Promise<Department[]>;
  /** Every district of the city, active or not. */
  districtIds(): Promise<string[]>;
  units(departmentId: string): Promise<DepartmentUnit[]>;
  useOf(departmentId: string): Promise<DepartmentUse>;
  /** Behind all others in the list, deleted ones too. */
  add(department: Department, units: readonly DepartmentUnit[]): Promise<void>;
  rename(department: Department): Promise<void>;
  /** Its row and its units stay. */
  close(department: Department, at: Date): Promise<void>;
  record(entry: DepartmentRecord): Promise<void>;
}

export interface DepartmentStore {
  list(cityId: string, page: PageRequest): Promise<AdminDepartment[] | Refusal>;
  /** Null for an unknown or deleted one, and in a city that is not published. */
  cityOf(id: string): Promise<string | null>;
  /** All or nothing. Changes of one city happen one after another, also those of categories. */
  inCity<T>(cityId: string, work: (change: DepartmentChange) => Promise<T>): Promise<T | Refusal>;
}

const toAdminDepartment = ({ id, name, enabled, version }: Department): AdminDepartment => ({
  ...{ id, name, enabled, version },
});

const REFUSALS: Record<DepartmentRefusal, () => Error> = {
  VERSION_CONFLICT: () => versionConflict('department'),
  categories: () => conflict([{ field: 'categories', reason: 'INVALID' }]),
  routes: () => conflict([{ field: 'routes', reason: 'INVALID' }]),
};

/** ADM-06: what a platform admin does with departments. */
export class DepartmentAdmin {
  constructor(
    private readonly store: DepartmentStore,
    private readonly clock: Clock,
  ) {}

  list = (cityId: string, page: PageRequest) => this.store.list(cityId, page);

  async add(cityId: string, name: LocalizedText, { staffId }: AdminCall): Promise<AdminDepartment> {
    const added = await this.store.inCity(cityId, async (change) => {
      refuseReused(reusedNames(name, await change.departments()));
      const department: Department = {
        // Never from the name: former staff would get the complaints of a second one (D-21).
        ...{ id: randomUUID(), code: `added-${randomUUID()}` },
        ...{ cityId, name, enabled: true, version: 1 },
      };
      const units = unitsOf(department, await change.districtIds());
      await change.add(department, units);
      await change.record({
        ...{ actorId: staffId, cityId, departmentId: department.id, action: 'created' },
        ...{ before: null, after: { name, units }, at: this.clock.now() },
      });
      return department;
    });
    if (typeof added !== 'string') return toAdminDepartment(added);
    throw added === 'NOT_READY' ? unavailable() : cityNotFound();
  }

  async rename(
    id: string,
    { version, name }: { readonly version: number; readonly name: LocalizedText },
    { staffId }: AdminCall,
  ): Promise<AdminDepartment> {
    const renamed = await this.changing(id, async (change, all, known) => {
      if (known.version !== version) throw versionConflict('department');
      const others = all.filter((it) => it.id !== id);
      refuseReused(reusedNames(name, others, known));
      const next = renameDepartment(known, name);
      if (!next) return known;
      await change.rename(next);
      await change.record({
        ...{ actorId: staffId, cityId: known.cityId, departmentId: id, action: 'updated' },
        ...{ before: { name: known.name }, after: { name }, at: this.clock.now() },
      });
      return next;
    });
    return toAdminDepartment(renamed);
  }

  /** Closes it for good. Nothing that refers to its units is changed (D-01). */
  async delete(id: string, version: number, { staffId }: AdminCall): Promise<void> {
    await this.changing(id, async (change, _all, known) => {
      const refusal = closingRefusal(known, version, await change.useOf(id));
      if (refusal) throw REFUSALS[refusal]();
      const at = this.clock.now();
      const units = await change.units(id);
      await change.close(known, at);
      await change.record({
        ...{ actorId: staffId, cityId: known.cityId, departmentId: id, action: 'deleted' },
        ...{ before: { name: known.name, units }, after: null, at },
      });
      return true;
    });
  }

  private async changing<T extends object | boolean>(
    id: string,
    work: (change: DepartmentChange, all: Department[], known: Department) => Promise<T>,
  ): Promise<T> {
    const cityId = await this.store.cityOf(id);
    if (cityId === null) throw departmentNotFound();
    const result = await this.store.inCity(cityId, async (change) => {
      const all = await change.departments();
      const known = all.find((it) => it.id === id);
      // Deleted while this change waited for the city.
      if (!known) throw departmentNotFound();
      return work(change, all, known);
    });
    if (typeof result !== 'string') return result;
    throw result === 'NOT_READY' ? unavailable() : departmentNotFound();
  }
}
