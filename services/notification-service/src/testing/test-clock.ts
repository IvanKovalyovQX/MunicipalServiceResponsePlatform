import { ProblemError, systemClock, type Clock } from '@msrp/service-kit';
import { Body, Controller, HttpCode, Post } from '@nestjs/common';

let fixed: Date | null = null;

/** Real time until a test sets a moment; then it stands still at that moment. */
export const testClock: Clock = { now: () => new Date(fixed ?? systemClock.now()) };

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;

@Controller('test/clock')
export class TestClockController {
  /** `{ "now": "2026-12-24T12:00:00Z" }` sets the time; `{ "now": null }` returns to real time. */
  @Post()
  @HttpCode(200)
  set(@Body() body: unknown) {
    const now = typeof body === 'object' && body !== null && 'now' in body ? body.now : undefined;
    if (now === null) fixed = null;
    else if (typeof now === 'string' && ISO.test(now) && !Number.isNaN(Date.parse(now)))
      fixed = new Date(now);
    else throw new ProblemError(400, 'VALIDATION_FAILED', 'now must be a UTC time or null');
    return { now: testClock.now().toISOString() };
  }
}
