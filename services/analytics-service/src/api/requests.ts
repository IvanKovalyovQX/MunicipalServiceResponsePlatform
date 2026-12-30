import { PERIOD_FORMAT } from '@msrp/contracts/statistics';
import { isUuid } from '@msrp/service-kit';
import { badRequest, invalid } from '../application/problems.ts';
import type { SummaryRequest } from '../application/summary.ts';
import type { Reader } from './access.ts';

const NAMES = ['period', 'cityId'];

/** Values are `unknown`: a repeated parameter arrives as an array. */
export function readSummaryRequest(
  query: Readonly<Record<string, unknown>>,
  reader: Reader,
): SummaryRequest {
  const unknown = Object.keys(query).find((name) => !NAMES.includes(name));
  if (unknown !== undefined) {
    // The name is the client's own text, so it is only repeated when it looks like a name.
    if (/^[A-Za-z]{1,32}$/.test(unknown)) throw invalid(unknown);
    throw badRequest(`Only ${NAMES.join(', ')} are accepted`);
  }
  const { period, cityId } = query;
  if (period !== undefined && !(typeof period === 'string' && PERIOD_FORMAT.test(period))) {
    throw invalid('period');
  }
  if (reader.cityId !== null) {
    // Not ignored, not even the own one: the answer would be of another city than was asked for.
    if (cityId !== undefined) throw invalid('cityId');
    return { cityId: reader.cityId, isChosen: false, period };
  }
  if (cityId === undefined) throw invalid('cityId', 'REQUIRED');
  if (!isUuid(cityId)) throw invalid('cityId');
  return { cityId: cityId.toLowerCase(), isChosen: true, period };
}
