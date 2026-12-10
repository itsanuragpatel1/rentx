export const DELIVERY_FEE_INR = 149;

export const blockingBookingStatuses = Object.freeze([
  'requested', 'approved', 'confirmed', 'active', 'return_requested', 'overdue', 'disputed'
]);

export function calculateDeliveryFee(fulfillmentMode) {
  return fulfillmentMode === 'delivery' ? DELIVERY_FEE_INR : 0;
}

export function overlaps(startA, endA, startB, endB) {
  return new Date(startA) < new Date(endB) && new Date(endA) > new Date(startB);
}

export function calculateRentalDays(startAt, endAt) {
  const duration = new Date(endAt).getTime() - new Date(startAt).getTime();
  return Math.ceil(duration / 86400000);
}

/**
 * Exposes pickupOtp only to the renter (at pickup) and returnOtp only to the owner (at return),
 * while stripping all raw OTP hashes, stored codes, and expiry timestamps from serialized payloads.
 */
export function serializeBookingForUser(booking, userId) {
  if (!booking) return booking;
  const json = typeof booking.toJSON === 'function' ? booking.toJSON() : { ...booking };
  const renterId = String(booking.renter?._id || booking.renter || '');
  const ownerId = String(booking.owner?._id || booking.owner || '');
  const viewerId = String(userId || '');
  const hasValidOtp = Boolean(booking.otpExpiresAt && new Date(booking.otpExpiresAt) >= new Date());

  delete json.pickupOtpHash;
  delete json.pickupOtpCode;
  delete json.returnOtpHash;
  delete json.returnOtpCode;
  delete json.otpExpiresAt;

  if (viewerId === renterId && booking.status === 'confirmed' && booking.pickupOtpCode && hasValidOtp) {
    json.pickupOtp = booking.pickupOtpCode;
  }
  if (viewerId === ownerId && ['active', 'overdue', 'return_requested'].includes(booking.status) && booking.returnOtpCode && hasValidOtp) {
    json.returnOtp = booking.returnOtpCode;
  }
  return json;
}
