import type { Clock } from '@msrp/service-kit';
import type { LocalizedText } from '../domain/map.ts';
import { stateOf } from '../domain/map-update.ts';
import type { MapUpdateStore } from './map-update.ts';
import { cityNotFound, complaintsUnavailable, notPossible, updateNotFound } from './problems.ts';

/** What a publication would take away. It is saved with the report and never changes. */
export interface EffectBasis {
  readonly hiddenObjects: readonly string[];
  readonly goneDistricts: readonly { readonly id: string; readonly name: LocalizedText }[];
}

export interface OpenComplaintCounts {
  readonly objects: ReadonlyMap<string, number>;
  readonly districts: ReadonlyMap<string, number>;
}
/** The open complaints of a city, which only complaint-service knows. */
export interface OpenComplaints {
  count(cityId: string): Promise<OpenComplaintCounts>;
}

export interface MapEffectsView {
  readonly openOnHidden: number;
  readonly districts: readonly { readonly name: LocalizedText; readonly openComplaints: number }[];
}

/** ADM-04: how many open complaints a report would affect, as they are now. */
export class MapEffects {
  constructor(
    private readonly store: Pick<MapUpdateStore, 'read' | 'effects'>,
    private readonly complaints: OpenComplaints,
    private readonly clock: Clock,
  ) {}

  async read(cityId: string, updateId: string): Promise<MapEffectsView> {
    const found = await this.store.read(cityId);
    if (!found) throw cityNotFound();
    if (found.update?.id !== updateId) throw updateNotFound();
    const { state } = stateOf(found.update, found.facts, this.clock.now());
    if (state !== 'READY') throw notPossible('The update has no report that waits');
    const basis = await this.store.effects(updateId);
    if (!basis) throw notPossible('The report has no figures of its effect');
    const { hiddenObjects, goneDistricts } = basis;
    if (hiddenObjects.length + goneDistricts.length === 0) {
      return { openOnHidden: 0, districts: [] };
    }
    const open = await this.complaints.count(cityId).catch(() => {
      throw complaintsUnavailable();
    });
    return {
      openOnHidden: hiddenObjects.reduce((sum, id) => sum + (open.objects.get(id) ?? 0), 0),
      districts: goneDistricts.map(({ id, name }) => ({
        name,
        openComplaints: open.districts.get(id) ?? 0,
      })),
    };
  }
}
