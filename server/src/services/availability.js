import { createHash, randomInt, randomUUID } from 'node:crypto';
import { Listing } from '../models/Listing.js';
import { Booking } from '../models/Booking.js';
import { httpError } from '../middleware/errors.js';
import { blockingBookingStatuses, calculateDeliveryFee, calculateRentalDays } from './bookingRules.js';

export async function createBookingWithAvailability({ listing, renter, startAt, endAt, fulfillmentMode = 'self_pickup', dropAddress = '' }) {
  const token = randomUUID();
  const lock = await Listing.findOneAndUpdate(
    {
      _id: listing._id,
      status: 'approved',
      $or: [{ bookingLockToken: null }, { bookingLockExpiresAt: { $lt: new Date() } }]
    },
    { $set: { bookingLockToken: token, bookingLockExpiresAt: new Date(Date.now() + 120000) } },
    { new: true }
  );
  if (!lock) throw httpError(409, 'This listing is busy. Please retry in a moment.');

  try {
    const conflict = await Booking.exists({
      listing: listing._id,
      orderType: { $ne: 'buy' },
      status: { $in: blockingBookingStatuses },
      startAt: { $lt: endAt },
      endAt: { $gt: startAt }
    });
    if (conflict) throw httpError(409, 'Those dates are no longer available.');
    const days = calculateRentalDays(startAt, endAt);
    const deliveryFee = calculateDeliveryFee(fulfillmentMode);
    const pickupAddress = [listing.location?.address, listing.location?.city].filter(Boolean).join(', ');
    const isDelivery = fulfillmentMode === 'delivery';
    const isInstant = listing.bookingMode === 'instant';
    const pickupOtp = isInstant ? String(randomInt(100000, 1000000)) : null;

    return await Booking.create({
      listing: listing._id,
      renter,
      owner: listing.owner,
      orderType: 'rent',
      startAt,
      endAt,
      status: isInstant ? 'confirmed' : 'requested',
      ...(isInstant ? {
        pickupOtpHash: createHash('sha256').update(pickupOtp).digest('hex'),
        otpExpiresAt: new Date(new Date(startAt).getTime() + 24 * 60 * 60 * 1000)
      } : {}),
      fulfillment: {
        mode: fulfillmentMode,
        pickupAddress,
        dropAddress: isDelivery ? dropAddress : '',
        trackingStatus: isDelivery ? 'pending_dispatch' : 'not_required',
        trackingCode: isDelivery ? `RX-${randomUUID().slice(0, 8).toUpperCase()}` : '',
        trackingNote: isDelivery ? 'Awaiting dispatch assignment from operations desk.' : '',
        updatedAt: new Date()
      },
      payment: {
        amount: days * listing.pricePerDay + deliveryFee,
        deliveryFee,
        depositAmount: listing.deposit,
        status: isInstant ? 'paid' : 'unpaid',
        method: 'simulated',
        ...(isInstant ? { paidAt: new Date(), reference: `SIM-INST-${randomUUID()}` } : {})
      }
    });
  } finally {
    await Listing.updateOne({ _id: listing._id, bookingLockToken: token }, { $unset: { bookingLockToken: 1, bookingLockExpiresAt: 1 } });
  }
}
