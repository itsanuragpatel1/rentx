import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DELIVERY_FEE_INR,
  blockingBookingStatuses,
  calculateDeliveryFee,
  calculateRentalDays,
  overlaps,
  serializeBookingForUser
} from '../src/services/bookingRules.js';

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

test('delivery fee is zero for direct pickup and fixed INR charge for delivery', () => {
  assert.equal(calculateDeliveryFee('self_pickup'), 0);
  assert.equal(calculateDeliveryFee('delivery'), DELIVERY_FEE_INR);
  assert.ok(DELIVERY_FEE_INR > 0);
});

test('serializeBookingForUser exposes pickupOtp only to renter and returnOtp only to owner', () => {
  const future = new Date(Date.now() + 60 * 60 * 1000);
  const pickupBooking = {
    _id: 'b1',
    renter: { _id: 'renter1', name: 'Renter' },
    owner: { _id: 'owner1', name: 'Owner' },
    status: 'confirmed',
    pickupOtpHash: 'secret-hash',
    pickupOtpCode: '482910',
    otpExpiresAt: future
  };

  const forRenterAtPickup = serializeBookingForUser(pickupBooking, 'renter1');
  const forOwnerAtPickup = serializeBookingForUser(pickupBooking, 'owner1');
  assert.equal(forRenterAtPickup.pickupOtp, '482910');
  assert.equal(forRenterAtPickup.pickupOtpCode, undefined);
  assert.equal(forRenterAtPickup.pickupOtpHash, undefined);
  assert.equal(forOwnerAtPickup.pickupOtp, undefined);
  assert.equal(forOwnerAtPickup.pickupOtpCode, undefined);

  const returnBooking = {
    _id: 'b2',
    renter: 'renter1',
    owner: 'owner1',
    status: 'return_requested',
    returnOtpHash: 'secret-hash-2',
    returnOtpCode: '917305',
    otpExpiresAt: future
  };

  const forOwnerAtReturn = serializeBookingForUser(returnBooking, 'owner1');
  const forRenterAtReturn = serializeBookingForUser(returnBooking, 'renter1');
  assert.equal(forOwnerAtReturn.returnOtp, '917305');
  assert.equal(forOwnerAtReturn.returnOtpCode, undefined);
  assert.equal(forRenterAtReturn.returnOtp, undefined);

  const expiredBooking = { ...returnBooking, otpExpiresAt: new Date(Date.now() - 1000) };
  assert.equal(serializeBookingForUser(expiredBooking, 'owner1').returnOtp, undefined);
});
