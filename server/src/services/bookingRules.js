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
