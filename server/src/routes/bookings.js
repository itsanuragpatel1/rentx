import { Router } from 'express';
import mongoose from 'mongoose';
import rateLimit from 'express-rate-limit';
import { createHash, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import PDFDocument from 'pdfkit';
import multer from 'multer';
import { z } from 'zod';
import { Booking } from '../models/Booking.js';
import { Listing } from '../models/Listing.js';
import { Dispute } from '../models/Dispute.js';
import { Review } from '../models/Review.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { httpError } from '../middleware/errors.js';
import { createBookingWithAvailability } from '../services/availability.js';
import { calculateDeliveryFee, serializeBookingForUser } from '../services/bookingRules.js';
import { formatINR } from '../services/emailTemplates.js';
import { notifyUser } from '../services/notifications.js';
import { emitBookingUpdate } from '../services/realtime.js';
import { uploadImage } from '../services/uploads.js';

const router = Router();
const otpLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false });
const isCloudinaryUrl = (value) => {
  try { return new URL(value).hostname === 'res.cloudinary.com'; } catch { return false; }
};
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024 }, fileFilter: (_req, file, done) => {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) return done(httpError(400, 'Upload a JPEG, PNG, or WebP image.'));
  done(null, true);
} });
const populateBooking = (query) => query
  .select('+pickupOtpCode +returnOtpCode +otpExpiresAt')
  .populate('listing', 'title category location images pricePerDay deposit allowBuy buyPrice bookingMode')
  .populate('renter', 'name email avatarUrl')
  .populate('owner', 'name email avatarUrl');

const hashOtp = (otp) => createHash('sha256').update(otp).digest('hex');
const createOtp = () => String(randomInt(100000, 1000000));
const matchesOtp = (expectedHash, otp) => {
  const expected = Buffer.from(expectedHash, 'hex');
  const actual = Buffer.from(hashOtp(otp), 'hex');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
};

function isParticipant(booking, user) {
  return booking.renter.id === user.id || booking.owner.id === user.id;
}

async function getBooking(id) {
  const booking = await populateBooking(Booking.findById(id));
  if (!booking) throw httpError(404, 'Booking not found.');
  return booking;
}

router.get('/', requireAuth, asyncHandler(async (req, res) => {
  const filter = req.user.roles.includes('admin')
    ? {}
    : { $or: [{ renter: req.user.id }, { owner: req.user.id }] };
  const bookings = await populateBooking(Booking.find(filter).sort({ createdAt: -1 }).limit(100));
  res.json({ bookings: bookings.map((item) => serializeBookingForUser(item, req.user.id)) });
}));

router.post('/', requireAuth, asyncHandler(async (req, res) => {
  const { listingId, startAt, endAt, fulfillmentMode, dropAddress } = z.object({
    listingId: z.string().regex(/^[a-f\d]{24}$/i),
    startAt: z.coerce.date(),
    endAt: z.coerce.date(),
    fulfillmentMode: z.enum(['self_pickup', 'delivery']).optional().default('self_pickup'),
    dropAddress: z.string().trim().max(300).optional().default('')
  }).parse(req.body);
  if (endAt <= startAt) throw httpError(400, 'The return date must be after the pickup date.');
  if (startAt < new Date(Date.now() - 60000)) throw httpError(400, 'The pickup date must be in the future.');
  if (fulfillmentMode === 'delivery' && dropAddress.length < 6) {
    throw httpError(400, 'Enter a complete delivery drop address (at least 6 characters).');
  }
  if (req.user.kyc.status !== 'approved') throw httpError(403, 'Complete identity verification before booking.');
  const listing = await Listing.findOne({ _id: listingId, status: 'approved' });
  if (!listing) throw httpError(404, 'Listing not found.');
  if (String(listing.owner) === req.user.id) throw httpError(400, 'You cannot book your own listing.');
  const booking = await createBookingWithAvailability({
    listing,
    renter: req.user.id,
    startAt,
    endAt,
    fulfillmentMode,
    dropAddress
  });
  const modeSummary = fulfillmentMode === 'delivery' ? ' (delivery requested)' : ' (direct pickup)';
  const isInstant = listing.bookingMode === 'instant';
  const rentDetails = [
    ['Item', listing.title],
    ['Booking mode', isInstant ? 'Instant booking (confirmed)' : 'Owner approval required'],
    ['Dates', `${startAt.toDateString()} – ${endAt.toDateString()}`],
    ['Fulfillment', fulfillmentMode === 'delivery' ? 'Pickup & drop delivery' : 'Direct pickup (Free)'],
    ['Pickup address', booking.fulfillment?.pickupAddress],
    ...(fulfillmentMode === 'delivery' ? [['Drop address', booking.fulfillment?.dropAddress], ['Tracking ID', booking.fulfillment?.trackingCode]] : []),
    ['Total rent + delivery', formatINR(booking.payment?.amount)],
    ['Refundable deposit', formatINR(booking.payment?.depositAmount)]
  ];
  await Promise.all([
    notifyUser(listing.owner, {
      type: 'booking',
      title: isInstant ? 'Instant booking confirmed' : 'New rental request',
      message: isInstant
        ? `${req.user.name} booked and paid for ${listing.title}${modeSummary}. Upload pickup photos to send the handoff OTP to the renter and unlock verification.`
        : `${req.user.name} requested ${listing.title}${modeSummary}.`,
      href: '/dashboard#bookings',
      meta: { orderType: 'rent', details: rentDetails }
    }),
    notifyUser(req.user.id, {
      type: 'booking',
      title: isInstant ? 'Booking confirmed' : 'Request sent',
      message: isInstant
        ? `Your instant booking for ${listing.title} is confirmed. Once the owner uploads pickup photos, your 6-digit pickup OTP will arrive by email and appear in your Order Timeline.`
        : `Your request for ${listing.title} is with the owner for approval.`,
      href: '/dashboard#bookings',
      meta: { orderType: 'rent', details: rentDetails }
    })
  ]);
  emitBookingUpdate(booking, isInstant ? 'booking:confirmed' : 'booking:requested');
  res.status(201).json({ booking, instantConfirmed: isInstant });
}));

router.post('/buy', requireAuth, asyncHandler(async (req, res) => {
  const { listingId, fulfillmentMode, dropAddress } = z.object({
    listingId: z.string().regex(/^[a-f\d]{24}$/i),
    fulfillmentMode: z.enum(['self_pickup', 'delivery']).optional().default('self_pickup'),
    dropAddress: z.string().trim().max(300).optional().default('')
  }).parse(req.body);
  if (fulfillmentMode === 'delivery' && dropAddress.length < 6) {
    throw httpError(400, 'Enter a complete delivery drop address (at least 6 characters).');
  }
  if (req.user.kyc.status !== 'approved') throw httpError(403, 'Complete identity verification before purchasing.');
  const listing = await Listing.findOne({ _id: listingId, status: 'approved' });
  if (!listing) throw httpError(404, 'Listing not found.');
  if (!listing.allowBuy || !listing.buyPrice) throw httpError(409, 'This listing is available for rent only.');
  if (String(listing.owner) === req.user.id) throw httpError(400, 'You cannot buy your own listing.');

  const deliveryFee = calculateDeliveryFee(fulfillmentMode);
  const pickupAddress = [listing.location?.address, listing.location?.city].filter(Boolean).join(', ');
  const isDelivery = fulfillmentMode === 'delivery';
  const startAt = new Date();
  const endAt = new Date(startAt.getTime() + 24 * 60 * 60 * 1000);

  const booking = await Booking.create({
    listing: listing._id,
    renter: req.user.id,
    owner: listing.owner,
    orderType: 'buy',
    startAt,
    endAt,
    status: 'confirmed',
    fulfillment: {
      mode: fulfillmentMode,
      pickupAddress,
      dropAddress: isDelivery ? dropAddress : '',
      trackingStatus: isDelivery ? 'pending_dispatch' : 'not_required',
      trackingCode: isDelivery ? `RX-${randomUUID().slice(0, 8).toUpperCase()}` : '',
      trackingNote: isDelivery ? 'Buy Now order awaiting dispatch.' : '',
      updatedAt: new Date()
    },
    payment: {
      status: 'paid',
      amount: listing.buyPrice + deliveryFee,
      deliveryFee,
      depositAmount: 0,
      method: 'simulated',
      paidAt: new Date(),
      reference: `SIM-BUY-${randomUUID()}`
    }
  });

  const modeSummary = isDelivery ? ' (pickup & drop delivery)' : ' (direct pickup)';
  const buyDetails = [
    ['Item', listing.title],
    ['Order type', 'Buy Now purchase'],
    ['Fulfillment', isDelivery ? 'Pickup & drop delivery' : 'Direct pickup (Free)'],
    ['Pickup address', booking.fulfillment?.pickupAddress],
    ...(isDelivery ? [['Drop address', booking.fulfillment?.dropAddress], ['Tracking ID', booking.fulfillment?.trackingCode]] : []),
    ['Total paid', formatINR(booking.payment?.amount)]
  ];
  await Promise.all([
    notifyUser(listing.owner, {
      type: 'booking',
      title: 'New Buy Now order',
      message: `${req.user.name} purchased ${listing.title}${modeSummary}. Upload pickup photos to send the handoff OTP to the buyer and unlock verification.`,
      href: '/dashboard#bookings',
      meta: { orderType: 'buy', details: buyDetails }
    }),
    notifyUser(req.user.id, {
      type: 'booking',
      title: 'Purchase confirmed',
      message: `Your Buy Now order for ${listing.title} is confirmed. Once the seller uploads handoff photos, your 6-digit OTP will arrive by email and appear in your Order Timeline.`,
      href: '/dashboard#bookings',
      meta: { orderType: 'buy', details: buyDetails }
    })
  ]);
  emitBookingUpdate(booking, 'booking:confirmed');
  res.status(201).json({ booking });
}));

router.get('/:id', requireAuth, asyncHandler(async (req, res) => {
  const booking = await getBooking(req.params.id);
  if (!isParticipant(booking, req.user) && !req.user.roles.includes('admin')) throw httpError(403, 'This booking is private.');
  res.json({ booking: serializeBookingForUser(booking, req.user.id) });
}));

router.post('/:id/decision', requireAuth, asyncHandler(async (req, res) => {
  const action = z.enum(['approve', 'decline']).parse(req.body.action);
  const updated = await Booking.findOneAndUpdate(
    { _id: req.params.id, owner: req.user.id, status: 'requested' },
    { $set: { status: action === 'approve' ? 'approved' : 'cancelled' } },
    { new: true, runValidators: true }
  );
  if (!updated) {
    const booking = await Booking.findById(req.params.id).select('owner');
    if (!booking) throw httpError(404, 'Booking not found.');
    if (String(booking.owner) !== req.user.id) throw httpError(403, 'Only the listing owner can respond.');
    throw httpError(409, 'This request has already been processed.');
  }
  await notifyUser(updated.renter, {
    type: 'booking',
    title: action === 'approve' ? 'Rental request approved' : 'Rental request declined',
    message: action === 'approve' ? 'Pay securely in the app to confirm your rental.' : 'The owner declined your request.',
    href: '/dashboard#bookings'
  });
  emitBookingUpdate(updated, action === 'approve' ? 'booking:approved' : 'booking:declined');
  res.json({ booking: updated });
}));

router.post('/:id/cancel', requireAuth, asyncHandler(async (req, res) => {
  const updated = await Booking.findOneAndUpdate(
    {
      _id: req.params.id,
      $or: [{ renter: req.user.id }, { owner: req.user.id }],
      status: { $in: ['requested', 'approved'] },
      'payment.status': 'unpaid'
    },
    { $set: { status: 'cancelled' } },
    { new: true, runValidators: true }
  );
  if (!updated) {
    const booking = await Booking.findById(req.params.id).select('renter owner status payment.status');
    if (!booking) throw httpError(404, 'Booking not found.');
    if (![String(booking.renter), String(booking.owner)].includes(req.user.id)) throw httpError(403, 'Only a booking participant can cancel this request.');
    throw httpError(409, 'Paid or in-progress rentals need support review rather than ordinary cancellation.');
  }
  const otherParty = String(updated.renter) === req.user.id ? updated.owner : updated.renter;
  await notifyUser(otherParty, { type: 'booking', title: 'Rental request cancelled', message: 'A participant cancelled this unpaid booking request.', href: '/dashboard#bookings' });
  emitBookingUpdate(updated, 'booking:cancelled');
  res.json({ booking: updated });
}));

router.post('/:id/pay', requireAuth, asyncHandler(async (req, res) => {
  const current = await Booking.findById(req.params.id);
  if (!current) throw httpError(404, 'Booking not found.');
  if (String(current.renter) !== req.user.id) throw httpError(403, 'Only the renter can make this payment.');
  if (current.status !== 'approved' || current.payment.status !== 'unpaid') throw httpError(409, 'This booking is not ready for payment.');
  const booking = await Booking.findOneAndUpdate(
    { _id: current.id, renter: req.user.id, status: 'approved', 'payment.status': 'unpaid' },
    { $set: {
      'payment.status': 'paid',
      'payment.paidAt': new Date(),
      'payment.reference': `SIM-${randomUUID()}`,
      status: 'confirmed'
    } },
    { new: true, runValidators: true }
  );
  if (!booking) throw httpError(409, 'This booking is not ready for payment.');
  await notifyUser(booking.owner, { type: 'booking', title: 'Rental confirmed', message: 'Payment is recorded. Upload pickup photos before handover to send the pickup OTP to the renter and unlock verification.', href: '/dashboard#bookings' });
  await notifyUser(booking.renter, { type: 'booking', title: 'Rental confirmed', message: 'Payment confirmed. Once the owner uploads pickup photos, your 6-digit pickup OTP will arrive by email and appear in your Order Timeline.', href: '/dashboard#bookings' });
  emitBookingUpdate(booking, 'booking:confirmed');
  res.json({
    message: 'Simulated payment recorded. No real money was charged.',
    booking: serializeBookingForUser(booking, req.user.id)
  });
}));

router.post('/:id/pickup-code', requireAuth, otpLimiter, asyncHandler(async (req, res) => {
  const current = await Booking.findById(req.params.id);
  if (!current) throw httpError(404, 'Booking not found.');
  if (![String(current.renter), String(current.owner)].includes(req.user.id)) {
    throw httpError(403, 'Only a booking participant can request a pickup code.');
  }
  if (current.status !== 'confirmed' || current.payment.status !== 'paid') throw httpError(409, 'This booking is not ready for pickup verification.');
  if (!current.pickupEvidence?.urls?.length) throw httpError(409, 'Owner must upload pickup condition photos before generating the pickup OTP.');
  const pickupOtp = createOtp();
  const expiresAt = new Date(Math.max(Date.now(), current.startAt.getTime()) + 24 * 60 * 60 * 1000);
  const booking = await Booking.findOneAndUpdate(
    { _id: current.id, status: 'confirmed', 'payment.status': 'paid' },
    { $set: { pickupOtpHash: hashOtp(pickupOtp), pickupOtpCode: pickupOtp, otpExpiresAt: expiresAt } },
    { new: true, runValidators: true }
  ).select('+pickupOtpCode +otpExpiresAt');
  if (!booking) throw httpError(409, 'This booking is no longer ready for pickup verification.');
  await notifyUser(booking.renter, {
    type: 'booking',
    title: 'Pickup verification OTP',
    message: `Your pickup verification code is ${pickupOtp}. Share this OTP with the owner after inspecting the product to start your rental.`,
    href: '/dashboard#bookings',
    meta: {
      otp: pickupOtp,
      otpLabel: 'Pickup Verification OTP',
      otpNote: 'Share this 6-digit OTP with the owner once you inspect the item at handover.'
    }
  });
  emitBookingUpdate(booking, 'pickup:otp_sent');
  res.json({
    message: 'Pickup verification OTP sent to the renter’s email and Order Timeline.',
    booking: serializeBookingForUser(booking, req.user.id)
  });
}));

router.post('/:id/pickup', requireAuth, otpLimiter, asyncHandler(async (req, res) => {
  const { otp, note = '' } = z.object({ otp: z.string().regex(/^\d{6}$/), note: z.string().max(1000).optional().default('') }).parse(req.body);
  const booking = await Booking.findById(req.params.id).select('+pickupOtpHash +pickupOtpCode +otpExpiresAt');
  if (!booking) throw httpError(404, 'Booking not found.');
  if (String(booking.owner) !== req.user.id) throw httpError(403, 'Only the owner can verify pickup using the renter’s OTP.');
  if (booking.status !== 'confirmed' || !booking.pickupOtpHash) throw httpError(409, 'This booking is not ready for pickup verification.');
  if (!booking.pickupEvidence?.urls?.length) throw httpError(409, 'Owner must upload pickup condition photos before verifying pickup.');
  if (!booking.otpExpiresAt || booking.otpExpiresAt < new Date()) throw httpError(400, 'The pickup code has expired. Request a new code.');
  if (!matchesOtp(booking.pickupOtpHash, otp)) throw httpError(400, 'Pickup code is incorrect.');
  const nextStatus = booking.orderType === 'buy' ? 'returned' : 'active';
  const set = { status: nextStatus, pickupEvidence: { note: note || booking.pickupEvidence?.note || '', submittedAt: booking.pickupEvidence?.submittedAt || new Date(), urls: booking.pickupEvidence?.urls || [] } };
  if (booking.orderType === 'buy') {
    set.actualReturnedAt = new Date();
    set['payment.status'] = 'settled';
  }
  const updated = await Booking.findOneAndUpdate(
    { _id: booking.id, owner: req.user.id, status: 'confirmed', pickupOtpHash: booking.pickupOtpHash, otpExpiresAt: { $gte: new Date() } },
    { $set: set, $unset: { pickupOtpHash: 1, pickupOtpCode: 1, otpExpiresAt: 1 } },
    { new: true, runValidators: true }
  );
  if (!updated) throw httpError(409, 'Pickup has already been verified or the code expired.');
  await Promise.all([
    notifyUser(booking.owner, {
      type: 'booking',
      title: booking.orderType === 'buy' ? 'Purchase handoff verified' : 'Pickup verified — rental active',
      message: booking.orderType === 'buy' ? 'You verified buyer handoff with the OTP.' : 'Pickup OTP verified. Rental is now ACTIVE.',
      href: '/dashboard#bookings'
    }),
    notifyUser(booking.renter, {
      type: 'booking',
      title: booking.orderType === 'buy' ? 'Purchase handoff completed' : 'Pickup verified — rental active',
      message: booking.orderType === 'buy' ? 'Your purchased item handoff is complete.' : 'Owner verified your pickup OTP. Your rental is now ACTIVE.',
      href: '/dashboard#bookings'
    })
  ]);
  emitBookingUpdate(updated, 'pickup:verified');
  res.json({ booking: serializeBookingForUser(updated, req.user.id) });
}));

router.post('/:id/return-request', requireAuth, otpLimiter, asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id).select('+returnOtpHash +returnOtpCode +otpExpiresAt');
  if (!booking) throw httpError(404, 'Booking not found.');
  if (booking.orderType === 'buy') throw httpError(409, 'Purchased items do not require a return.');
  if (![String(booking.renter), String(booking.owner)].includes(req.user.id)) {
    throw httpError(403, 'Only a booking participant can request a return OTP.');
  }
  if (!['active', 'overdue', 'return_requested'].includes(booking.status)) throw httpError(409, 'This booking cannot be returned in its current state.');
  if (!booking.returnEvidence?.urls?.length) throw httpError(409, 'Renter must upload return condition photos before the return OTP is generated.');
  const returnOtp = createOtp();
  const updated = await Booking.findOneAndUpdate(
    {
      _id: booking.id,
      status: { $in: ['active', 'overdue', 'return_requested'] }
    },
    { $set: { status: 'return_requested', returnOtpHash: hashOtp(returnOtp), returnOtpCode: returnOtp, otpExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) } },
    { new: true, runValidators: true }
  ).select('+returnOtpCode +otpExpiresAt');
  if (!updated) throw httpError(409, 'This booking cannot be returned in its current state.');
  await notifyUser(booking.owner, {
    type: 'booking',
    title: 'Return verification OTP',
    message: `Your return verification code is ${returnOtp}. Inspect the returned item, then share this OTP with the renter to complete return.`,
    href: '/dashboard#bookings',
    meta: {
      otp: returnOtp,
      otpLabel: 'Return Verification OTP',
      otpNote: 'Inspect the returned item, then share this 6-digit OTP with the renter to complete return.'
    }
  });
  emitBookingUpdate(updated, 'return:otp_sent');
  res.json({
    message: 'Return verification OTP sent to the owner’s email and Order Timeline.',
    booking: serializeBookingForUser(updated, req.user.id)
  });
}));

router.patch('/:id/return-inspection', requireAuth, asyncHandler(async (req, res) => {
  const { inspectionOutcome, damageNote = '' } = z.object({
    inspectionOutcome: z.enum(['no_issue', 'damage_reported']),
    damageNote: z.string().trim().max(3000).optional().default('')
  }).parse(req.body);
  if (inspectionOutcome === 'damage_reported' && damageNote.length < 20) {
    throw httpError(400, 'Describe the damage or issue in at least 20 characters.');
  }
  const booking = await Booking.findById(req.params.id).select('+returnOtpCode +otpExpiresAt');
  if (!booking) throw httpError(404, 'Booking not found.');
  if (booking.orderType === 'buy') throw httpError(409, 'Purchased items do not have return inspections.');
  if (String(booking.owner) !== req.user.id) throw httpError(403, 'Only the owner can record the return inspection.');
  if (!['active', 'overdue', 'return_requested'].includes(booking.status)) {
    throw httpError(409, 'Return inspection can only be updated before return completion.');
  }
  booking.returnInspection = {
    outcome: inspectionOutcome,
    note: inspectionOutcome === 'damage_reported' ? damageNote : (damageNote || 'Returned in good condition — no issues reported.'),
    checkedAt: new Date()
  };
  await booking.save();
  emitBookingUpdate(booking, 'return:inspection_updated');
  res.json({ booking: serializeBookingForUser(booking, req.user.id) });
}));

router.post('/:id/return', requireAuth, otpLimiter, asyncHandler(async (req, res) => {
  const { otp } = z.object({ otp: z.string().regex(/^\d{6}$/) }).parse(req.body);
  const booking = await Booking.findById(req.params.id).select('+returnOtpHash +returnOtpCode +otpExpiresAt');
  if (!booking) throw httpError(404, 'Booking not found.');
  if (String(booking.renter) !== req.user.id) throw httpError(403, 'Only the renter can verify return with the owner’s OTP.');
  if (booking.status !== 'return_requested' || !booking.returnOtpHash) throw httpError(409, 'Return verification is not ready yet. Renter must upload return photos first.');
  if (!booking.returnEvidence?.urls?.length) throw httpError(409, 'Renter must upload return condition photos before verifying return.');
  if (!booking.otpExpiresAt || booking.otpExpiresAt < new Date()) throw httpError(400, 'The return code has expired. Request a new code.');
  if (!matchesOtp(booking.returnOtpHash, otp)) throw httpError(400, 'Return code is incorrect.');

  const returnedAt = new Date();
  const inspectionOutcome = booking.returnInspection?.outcome || 'no_issue';
  const hasDamage = inspectionOutcome === 'damage_reported';

  if (!hasDamage) {
    const set = {
      status: 'returned',
      actualReturnedAt: returnedAt,
      returnInspection: {
        outcome: 'no_issue',
        note: booking.returnInspection?.note || 'Returned in good condition — no issues reported.',
        checkedAt: booking.returnInspection?.checkedAt || returnedAt
      },
      depositSettlement: {
        amountToOwner: 0,
        amountToRenter: booking.payment.depositAmount,
        note: 'Deposit returned after verified return with no issues.',
        settledAt: returnedAt
      },
      'payment.status': 'settled'
    };
    if (booking.recoveryCase?.openedAt) {
      set['recoveryCase.status'] = 'resolved';
      set['recoveryCase.resolution'] = 'Item returned and OTP verified.';
    }
    const updated = await Booking.findOneAndUpdate(
      { _id: booking.id, renter: req.user.id, status: 'return_requested', returnOtpHash: booking.returnOtpHash, otpExpiresAt: { $gte: returnedAt } },
      { $set: set, $unset: { returnOtpHash: 1, returnOtpCode: 1, otpExpiresAt: 1 } },
      { new: true, runValidators: true }
    );
    if (!updated) throw httpError(409, 'Return has already been verified or the code expired.');
    await Promise.all([
      notifyUser(booking.renter, { type: 'booking', title: 'Return verified — item returned', message: 'Return verification is complete and your refundable deposit has been released.', href: '/dashboard#bookings' }),
      notifyUser(booking.owner, { type: 'booking', title: 'Return verified — item returned', message: 'The renter verified return with your OTP. Booking is marked RETURNED.', href: '/dashboard#bookings' })
    ]);
    emitBookingUpdate(updated, 'return:verified');
    return res.json({ booking: serializeBookingForUser(updated, req.user.id) });
  }

  const damageNote = booking.returnInspection?.note || 'Owner reported damage during return inspection.';
  const session = await mongoose.startSession();
  let updated;
  let dispute;
  try {
    await session.withTransaction(async () => {
      const current = await Booking.findOne({
        _id: booking.id,
        renter: req.user.id,
        status: 'return_requested',
        returnOtpHash: booking.returnOtpHash,
        otpExpiresAt: { $gte: returnedAt }
      }).select('+returnOtpHash +returnOtpCode +otpExpiresAt').session(session);
      if (!current) throw httpError(409, 'Return has already been verified or the code expired.');
      [dispute] = await Dispute.create([{
        booking: current.id,
        openedBy: current.owner,
        reason: damageNote,
        evidenceUrls: current.returnEvidence?.urls || []
      }], { session });
      current.status = 'disputed';
      current.actualReturnedAt = returnedAt;
      current.disputeId = dispute.id;
      current.returnOtpHash = undefined;
      current.returnOtpCode = undefined;
      current.otpExpiresAt = undefined;
      if (current.recoveryCase?.openedAt) {
        current.recoveryCase.status = 'resolved';
        current.recoveryCase.resolution = 'Item returned with damage report opened for admin review.';
      }
      updated = await current.save({ session });
    });
  } finally {
    await session.endSession();
  }
  await Promise.all([
    notifyUser(booking.renter, { type: 'dispute', title: 'Return verified — damage complaint opened', message: 'Return was verified, and the owner damage report is queued for admin deposit settlement.', href: '/dashboard#bookings' }),
    notifyUser(booking.owner, { type: 'dispute', title: 'Return verified — dispute opened', message: 'Return OTP verified and your damage complaint is queued for admin review.', href: '/dashboard#bookings' })
  ]);
  emitBookingUpdate(updated, 'return:disputed');
  res.json({ booking: serializeBookingForUser(updated, req.user.id), dispute });
}));

router.post('/:id/evidence/:phase', requireAuth, upload.single('image'), asyncHandler(async (req, res) => {
  const phase = z.enum(['pickup', 'return']).parse(req.params.phase);
  if (!req.file) throw httpError(400, 'An evidence image is required.');
  const booking = await Booking.findById(req.params.id).select('+pickupOtpHash +pickupOtpCode +returnOtpHash +returnOtpCode +otpExpiresAt');
  if (!booking) throw httpError(404, 'Booking not found.');

  if (phase === 'pickup') {
    if (String(booking.owner) !== req.user.id) {
      throw httpError(403, 'Only the owner can upload pickup condition photos.');
    }
    if (booking.status !== 'confirmed') {
      throw httpError(409, 'Pickup photos can only be uploaded once payment is confirmed and before handoff.');
    }
  } else {
    if (String(booking.renter) !== req.user.id) {
      throw httpError(403, 'Only the renter can upload return condition photos.');
    }
    if (booking.orderType === 'buy') throw httpError(409, 'Purchased items do not require return photos.');
    if (!['active', 'overdue', 'return_requested'].includes(booking.status)) {
      throw httpError(409, 'Return photos can only be uploaded while the rental is active or awaiting return.');
    }
  }

  const record = phase === 'pickup' ? booking.pickupEvidence : booking.returnEvidence;
  if ((record.urls?.length || 0) >= 8) {
    throw httpError(409, `Maximum of 8 ${phase} photos allowed per booking.`);
  }
  const image = await uploadImage(req.file.buffer, { folder: 'evidence', privateFile: true });
  record.urls.push(image.url);
  record.submittedAt = new Date();

  let generatedOtp = null;
  if (phase === 'pickup') {
    if (!booking.pickupOtpHash || !booking.pickupOtpCode || !booking.otpExpiresAt || booking.otpExpiresAt < new Date()) {
      generatedOtp = createOtp();
      booking.pickupOtpHash = hashOtp(generatedOtp);
      booking.pickupOtpCode = generatedOtp;
      booking.otpExpiresAt = new Date(Math.max(Date.now(), booking.startAt.getTime()) + 24 * 60 * 60 * 1000);
    }
    await booking.save();
    if (generatedOtp) {
      await notifyUser(booking.renter, {
        type: 'booking',
        title: 'Pickup photos uploaded — share OTP with owner',
        message: `The owner uploaded pickup photos. Inspect the item and share OTP ${generatedOtp} with the owner to verify pickup.`,
        href: '/dashboard#bookings',
        meta: {
          otp: generatedOtp,
          otpLabel: 'Pickup Verification OTP',
          otpNote: 'Share this 6-digit OTP with the owner once you inspect the item at handover.'
        }
      });
    }
    emitBookingUpdate(booking, 'pickup:photos_uploaded');
  } else {
    if (['active', 'overdue'].includes(booking.status)) {
      booking.status = 'return_requested';
    }
    if (!booking.returnOtpHash || !booking.returnOtpCode || !booking.otpExpiresAt || booking.otpExpiresAt < new Date()) {
      generatedOtp = createOtp();
      booking.returnOtpHash = hashOtp(generatedOtp);
      booking.returnOtpCode = generatedOtp;
      booking.otpExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    }
    await booking.save();
    if (generatedOtp) {
      await notifyUser(booking.owner, {
        type: 'booking',
        title: 'Return photos uploaded — share return OTP after inspection',
        message: `The renter uploaded return photos. Inspect the item and share OTP ${generatedOtp} with the renter to complete return verification.`,
        href: '/dashboard#bookings',
        meta: {
          otp: generatedOtp,
          otpLabel: 'Return Verification OTP',
          otpNote: 'Inspect the returned item, then share this 6-digit OTP with the renter to complete return.'
        }
      });
    }
    emitBookingUpdate(booking, 'return:photos_uploaded');
  }

  res.status(201).json({
    message: `${phase === 'pickup' ? 'Owner pickup' : 'Renter return'} photo uploaded.`,
    url: image.url,
    booking: serializeBookingForUser(booking, req.user.id)
  });
}));

router.post('/:id/disputes', requireAuth, asyncHandler(async (req, res) => {
  const { reason, evidenceUrls = [] } = z.object({
    reason: z.string().trim().min(20).max(3000),
    evidenceUrls: z.array(z.string().url().refine(isCloudinaryUrl, 'Evidence must be uploaded to configured Cloudinary storage.')).max(10).optional().default([])
  }).parse(req.body);
  const booking = await Booking.findById(req.params.id);
  if (!booking) throw httpError(404, 'Booking not found.');
  if (![String(booking.renter), String(booking.owner)].includes(req.user.id)) throw httpError(403, 'This booking is private.');
  if (!['active', 'return_requested', 'overdue', 'returned', 'completed'].includes(booking.status)) throw httpError(409, 'This booking cannot be disputed in its current state.');
  if (booking.disputeId) throw httpError(409, 'A dispute has already been opened.');
  const session = await mongoose.startSession();
  let dispute;
  try {
    await session.withTransaction(async () => {
      const currentBooking = await Booking.findById(booking.id).session(session);
      if (!currentBooking || currentBooking.disputeId || !['active', 'return_requested', 'overdue', 'returned', 'completed'].includes(currentBooking.status)) {
        throw httpError(409, 'This booking has already changed and cannot be disputed.');
      }
      [dispute] = await Dispute.create([{ booking: currentBooking.id, openedBy: req.user.id, reason, evidenceUrls }], { session });
      currentBooking.status = 'disputed';
      currentBooking.disputeId = dispute.id;
      await currentBooking.save({ session });
    });
  } finally {
    await session.endSession();
  }
  const otherParty = String(booking.renter) === req.user.id ? booking.owner : booking.renter;
  await notifyUser(otherParty, { type: 'dispute', title: 'A rental dispute was opened', message: 'An administrator will review the case and evidence.', href: '/dashboard#bookings' });
  emitBookingUpdate(booking, 'dispute:opened');
  res.status(201).json({ dispute });
}));

router.post('/:id/reviews', requireAuth, asyncHandler(async (req, res) => {
  const { rating, comment = '' } = z.object({ rating: z.number().int().min(1).max(5), comment: z.string().max(1500).optional().default('') }).parse(req.body);
  const booking = await Booking.findById(req.params.id);
  if (!booking) throw httpError(404, 'Booking not found.');
  if (String(booking.renter) !== req.user.id) throw httpError(403, 'Only the renter can review this rental.');
  if (!['returned', 'completed'].includes(booking.status)) throw httpError(409, 'Reviews are available after a verified completed rental.');
  const review = await Review.create({ booking: booking.id, listing: booking.listing, renter: req.user.id, rating, comment });
  const stats = await Review.aggregate([{ $match: { listing: booking.listing } }, { $group: { _id: '$listing', average: { $avg: '$rating' }, count: { $sum: 1 } } }]);
  await Listing.updateOne({ _id: booking.listing }, { $set: { averageRating: stats[0]?.average || 0, reviewCount: stats[0]?.count || 0 } });
  res.status(201).json({ review });
}));

router.get('/:id/recovery-report.pdf', requireAuth, asyncHandler(async (req, res) => {
  const booking = await getBooking(req.params.id);
  if (!isParticipant(booking, req.user) && !req.user.roles.includes('admin')) throw httpError(403, 'This recovery report is private.');
  if (!booking.recoveryCase?.openedAt) throw httpError(404, 'No recovery report exists for this booking.');
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="rental-incident-${booking.id}.pdf"`);
  const doc = new PDFDocument({ margin: 56 });
  doc.pipe(res);
  doc.fontSize(22).text('Rental incident report', { continued: false });
  doc.moveDown().fontSize(11).text(`Report generated: ${new Date().toISOString()}`);
  doc.moveDown().fontSize(14).text('Booking details');
  doc.fontSize(11).text(`Reference: ${booking.id}`);
  doc.text(`Item: ${booking.listing.title}`);
  doc.text(`Renter: ${booking.renter.name} (${booking.renter.email})`);
  doc.text(`Owner: ${booking.owner.name} (${booking.owner.email})`);
  doc.text(`Scheduled return: ${booking.endAt.toISOString()}`);
  doc.text(`Recovery opened: ${booking.recoveryCase.openedAt.toISOString()}`);
  doc.text(`Actual return: ${booking.actualReturnedAt ? booking.actualReturnedAt.toISOString() : 'Not recorded'}`);
  doc.text(`Case status: ${booking.recoveryCase.status || 'open'}`);
  doc.moveDown().fontSize(14).text('Evidence notes');
  doc.fontSize(11).text(`Pickup: ${booking.pickupEvidence.note || 'No note recorded.'}`);
  doc.text(`Return: ${booking.returnEvidence.note || 'No note recorded.'}`);
  doc.moveDown().fontSize(9).fillColor('#555').text('This report is generated from marketplace records and does not constitute a legal determination.');
  doc.end();
}));

export default router;
