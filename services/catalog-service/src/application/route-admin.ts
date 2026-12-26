import type {
  AdminCategoryRouting,
  AdminRoutingRule,
  AdminUnit,
  ChangeRoutingRule,
} from '@msrp/contracts';
import type { Clock } from '@msrp/service-kit';
import { canLeadTo, routeChange } from '../domain/routes.ts';
import type { PageRequest, Refusal } from './catalog.ts';
import type { AdminCall } from './category-admin.ts';
import {
  categoryNotFound,
  districtNotFound,
  invalid,
  unavailable,
  versionConflict,
} from './problems.ts';

export interface RoutePlace {
  readonly categoryId: string;
  readonly districtId: string;
}
interface RouteValue {
  readonly districtId: string;
  /** Null for no route. */
  readonly unitId: string | null;
}
export interface RouteRecord {
  readonly actorId: string;
  readonly cityId: string;
  readonly categoryId: string;
  readonly action: 'routed';
  readonly before: RouteValue;
  readonly after: RouteValue;
  readonly at: Date;
}

/** One transaction that has the city for itself. */
export interface RouteChange {
  hasCategory(id: string): Promise<boolean>;
  /** Null for a district that is not of this city. */
  rule(place: RoutePlace): Promise<AdminRoutingRule | null>;
  /** Closed: its department is deleted. */
  unit(id: string): Promise<{ districtId: string; isClosed: boolean } | null>;
  set(place: RoutePlace, unitId: string): Promise<void>;
  remove(place: RoutePlace): Promise<void>;
  record(entry: RouteRecord): Promise<void>;
}

export interface RouteStore {
  /** Every category with one rule for every district of the city. */
  routing(cityId: string, page: PageRequest): Promise<AdminCategoryRouting[] | Refusal>;
  /** Those that a route can lead to. */
  units(cityId: string, page: PageRequest): Promise<AdminUnit[] | Refusal>;
  /** Null for an unknown category, and in a city that is not published. */
  cityOf(categoryId: string): Promise<string | null>;
  /** All or nothing. Changes of one city happen one after another. */
  inCity<T>(cityId: string, work: (change: RouteChange) => Promise<T>): Promise<T | Refusal>;
}

/** ADM-06: where a platform admin sends the complaints of a category in a district. */
export class RouteAdmin {
  constructor(
    private readonly store: RouteStore,
    private readonly clock: Clock,
  ) {}

  routing = (cityId: string, page: PageRequest) => this.store.routing(cityId, page);
  units = (cityId: string, page: PageRequest) => this.store.units(cityId, page);

  /** Sets, changes or removes one route. Complaints that exist keep their unit. */
  async change(
    place: RoutePlace,
    wanted: ChangeRoutingRule,
    { staffId }: AdminCall,
  ): Promise<AdminRoutingRule> {
    const { categoryId, districtId } = place;
    const cityId = await this.store.cityOf(categoryId);
    if (cityId === null) throw categoryNotFound();
    const saved = await this.store.inCity(cityId, async (change) => {
      // Deleted while this change waited for the city.
      if (!(await change.hasCategory(categoryId))) throw categoryNotFound();
      const known = await change.rule(place);
      if (!known) throw districtNotFound();
      const current = known.unit?.id ?? null;
      const { unitId } = wanted;
      const step = routeChange(current, wanted);
      if (step === 'STALE') throw versionConflict('route');
      if (step === 'SAME') return known;
      if (unitId === null) await change.remove(place);
      else {
        if (!canLeadTo(await change.unit(unitId), districtId)) throw invalid('unitId');
        await change.set(place, unitId);
      }
      await change.record({
        ...{ actorId: staffId, cityId, categoryId, action: 'routed' },
        ...{ before: { districtId, unitId: current }, after: { districtId, unitId } },
        at: this.clock.now(),
      });
      return (await change.rule(place)) ?? known;
    });
    if (typeof saved !== 'string') return saved;
    throw saved === 'NOT_READY' ? unavailable() : categoryNotFound();
  }
}
