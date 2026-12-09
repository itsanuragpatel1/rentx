import test from 'node:test';
import assert from 'node:assert/strict';
import { blockingBookingStatuses, calculateRentalDays, overlaps } from '../src/services/bookingRules.js';

test('date ranges detect overlap but allow adjacent handoffs', () => {
  assert.equal(overlaps('2026-04-10T10:00:00Z', '2026-04-12T10:00:00Z', '2026-04-11T09:00:00Z', '2026-04-13T10:00:00Z'), true);
  assert.equal(overlaps('2026-04-10T10:00:00Z', '2026-04-12T10:00:00Z', '2026-04-12T10:00:00Z', '2026-04-13T10:00:00Z'), false);
});

test('rental duration rounds partial days up and every active request blocks dates', () => {
  assert.equal(calculateRentalDays('2026-04-10T10:00:00Z', '2026-04-11T09:00:00Z'), 1);
  assert.equal(calculateRentalDays('2026-04-10T10:00:00Z', '2026-04-11T10:01:00Z'), 2);
  assert.ok(blockingBookingStatuses.includes('requested'));
  assert.ok(blockingBookingStatuses.includes('overdue'));
  assert.ok(blockingBookingStatuses.includes('disputed'));
  assert.equal(blockingBookingStatuses.includes('completed'), false);
  assert.equal(blockingBookingStatuses.includes('cancelled'), false);
});
