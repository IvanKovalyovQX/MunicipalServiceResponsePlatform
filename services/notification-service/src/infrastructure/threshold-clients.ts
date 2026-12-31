import type { StaffContact } from '@msrp/contracts/internal';
import type { ControllerSource, UnitSource } from '../application/threshold-ports.ts';
import { parseContact } from '../domain/complaint-notice.ts';
import {
  parseControllers,
  parseUnitName,
  type ThresholdDelivery,
  type ThresholdNotice,
  type UnitName,
} from '../domain/threshold-email.ts';
import { getInternal, type InternalApi } from './internal-get.ts';

export class ControllerClient implements ControllerSource {
  constructor(private readonly api: InternalApi) {}

  /** A 410 here is a wrong answer, not an empty list: it must be asked again. */
  async recipients({ cityId, correlationId }: ThresholdNotice): Promise<string[]> {
    const path = `/internal/cities/${cityId}/controllers`;
    return parseControllers(await getInternal(this.api, { name: 'IDENTITY', path, correlationId }));
  }

  async contact(delivery: ThresholdDelivery): Promise<StaffContact | null> {
    const { cityId, staffId, correlationId } = delivery;
    const path = `/internal/cities/${cityId}/controllers/${staffId}/contact`;
    const answer = await getInternal(this.api, { name: 'IDENTITY', path, correlationId });
    return answer === null ? null : parseContact(answer);
  }
}

export class UnitClient implements UnitSource {
  constructor(private readonly api: InternalApi) {}

  async name({ cityId, unitId, correlationId }: ThresholdNotice): Promise<UnitName> {
    const path = `/internal/cities/${cityId}/units`;
    const answer = await getInternal(this.api, { name: 'CATALOG', path, correlationId });
    return parseUnitName(answer, unitId);
  }
}
