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
import { calculateDeliveryFee } from '../services/bookingRules.js';
import { formatINR } from '../services/emailTemplates.js';
import { notifyUser } from '../services/notifications.js';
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
const populateBooking = (query) => query.populate('listing', 'title category location images pricePerDay deposit allowBuy buyPrice bookingMode')
  .populate('renter', 'name email avatarUrl').populate('owner', 'name email avatarUrl');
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
  res.json({ bookings });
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
        ? `${req.user.name} booked and paid for ${listing.title}${modeSummary}.`
        : `${req.user.name} requested ${listing.title}${modeSummary}.`,
      href: '/dashboard#bookings',
      meta: { orderType: 'rent', details: rentDetails }
    }),
    notifyUser(req.user.id, {
      type: 'booking',
      title: isInstant ? 'Booking confirmed' : 'Request sent',
      message: isInstant
        ? `Your instant booking for ${listing.title} is confirmed. Upload a pickup photo in your order timeline to unlock the handoff OTP.`
        : `Your request for ${listing.title} is with the owner for approval.`,
      href: '/dashboard#bookings',
      meta: { orderType: 'rent', details: rentDetails }
    })
  ]);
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
  const pickupOtp = createOtp();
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
    pickupOtpHash: hashOtp(pickupOtp),
    otpExpiresAt: new Date(startAt.getTime() + 7 * 24 * 60 * 60 * 1000),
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
      message: `${req.user.name} purchased ${listing.title}${modeSummary}. Upload/confirm condition photo before verifying handoff OTP.`,
      href: '/dashboard#bookings',
      meta: { orderType: 'buy', details: buyDetails }
    }),
    notifyUser(req.user.id, {
      type: 'booking',
      title: 'Purchase confirmed',
      message: `Your Buy Now order for ${listing.title} is confirmed. Upload a handoff photo in your order timeline to unlock the pickup OTP.`,
      href: '/dashboard#bookings',
      meta: { orderType: 'buy', details: buyDetails }
    })
  ]);
  res.status(201).json({ booking });
}));

router.get('/:id', requireAuth, asyncHandler(async (req, res) => {
  const booking = await getBooking(req.params.id);
  if (!isParticipant(booking, req.user) && !req.user.roles.includes('admin')) throw httpError(403, 'This booking is private.');
  res.json({ booking });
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
    href: '/dashboard'
  });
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
  await notifyUser(otherParty, { type: 'booking', title: 'Rental request cancelled', message: 'A participant cancelled this unpaid booking request.', href: '/dashboard' });
  res.json({ booking: updated });
}));

router.post('/:id/pay', requireAuth, asyncHandler(async (req, res) => {
  const current = await Booking.findById(req.params.id);
  if (!current) throw httpError(404, 'Booking not found.');
  if (String(current.renter) !== req.user.id) throw httpError(403, 'Only the renter can make this payment.');
  if (current.status !== 'approved' || current.payment.status !== 'unpaid') throw httpError(409, 'This booking is not ready for payment.');
  const pickupOtp = createOtp();
  const booking = await Booking.findOneAndUpdate(
    { _id: current.id, renter: req.user.id, status: 'approved', 'payment.status': 'unpaid' },
    { $set: {
      'payment.status': 'paid',
      'payment.paidAt': new Date(),
      'payment.reference': `SIM-${randomUUID()}`,
      status: 'confirmed',
      pickupOtpHash: hashOtp(pickupOtp),
      otpExpiresAt: new Date(current.startAt.getTime() + 24 * 60 * 60 * 1000)
    } },
    { new: true, runValidators: true }
  );
  if (!booking) throw httpError(409, 'This booking is not ready for payment.');
  await notifyUser(booking.owner, { type: 'booking', title: 'Rental confirmed', message: 'Payment is recorded. Renter will upload a pickup condition photo before handoff.', href: '/dashboard' });
  await notifyUser(booking.renter, { type: 'booking', title: 'Rental confirmed', message: 'Payment confirmed. Upload a pickup condition photo in your order timeline to unlock your handoff OTP.', href: '/dashboard' });
  res.json({
    message: 'Simulated payment recorded. No real money was charged.',
    booking
  });
}));

router.post('/:id/pickup-code', requireAuth, otpLimiter, asyncHandler(async (req, res) => {
  const current = await Booking.findById(req.params.id);
  if (!current) throw httpError(404, 'Booking not found.');
  if (String(current.renter) !== req.user.id) throw httpError(403, 'Only the renter can request a pickup code.');
  if (current.status !== 'confirmed' || current.payment.status !== 'paid') throw httpError(409, 'This booking is not ready for pickup verification.');
  if (!current.pickupEvidence?.urls?.length) throw httpError(409, 'Upload at least one pickup condition photo before unlocking the pickup OTP.');
  const pickupOtp = createOtp();
  const expiresAt = new Date(Math.max(Date.now(), current.startAt.getTime()) + 24 * 60 * 60 * 1000);
  const booking = await Booking.findOneAndUpdate(
    { _id: current.id, renter: req.user.id, status: 'confirmed', 'payment.status': 'paid' },
    { $set: { pickupOtpHash: hashOtp(pickupOtp), otpExpiresAt: expiresAt } },
    { new: true, runValidators: true }
  );
  if (!booking) throw httpError(409, 'This booking is no longer ready for pickup verification.');
  await notifyUser(req.user.id, {
    type: 'booking',
    title: 'Pickup code ready',
    message: `Your pickup verification code is ${pickupOtp}. Show it to the owner at handoff.`,
    href: '/dashboard#bookings',
    meta: { otp: pickupOtp, otpLabel: 'Pickup Verification OTP' }
  });
  res.json({ message: 'Pickup verification code generated.', booking, pickupOtp });
}));

router.post('/:id/pickup', requireAuth, otpLimiter, asyncHandler(async (req, res) => {
  const { otp, note = '' } = z.object({ otp: z.string().regex(/^\d{6}$/), note: z.string().max(1000).optional().default('') }).parse(req.body);
  const booking = await Booking.findById(req.params.id).select('+pickupOtpHash +otpExpiresAt');
  if (!booking) throw httpError(404, 'Booking not found.');
  if (String(booking.owner) !== req.user.id) throw httpError(403, 'Only the listing owner can verify pickup.');
  if (booking.status !== 'confirmed' || !booking.pickupOtpHash) throw httpError(409, 'This booking is not ready for pickup verification.');
  if (!booking.pickupEvidence?.urls?.length) throw httpError(409, 'A pickup condition photo must be uploaded before verifying handoff.');
  if (Date.now() < booking.startAt.getTime()) throw httpError(409, 'Pickup verification is available from the scheduled start time.');
  if (!booking.otpExpiresAt || booking.otpExpiresAt < new Date()) throw httpError(400, 'The pickup code has expired. Ask the renter to refresh it.');
  if (!matchesOtp(booking.pickupOtpHash, otp)) throw httpError(400, 'Pickup code is incorrect.');
  const nextStatus = booking.orderType === 'buy' ? 'completed' : 'active';
  const set = { status: nextStatus, pickupEvidence: { note, submittedAt: new Date(), urls: booking.pickupEvidence?.urls || [] } };
  if (booking.orderType === 'buy') set.actualReturnedAt = new Date();
  const updated = await Booking.findOneAndUpdate(
    { _id: booking.id, owner: req.user.id, status: 'confirmed', pickupOtpHash: booking.pickupOtpHash, otpExpiresAt: { $gte: new Date() } },
    { $set: set, $unset: { pickupOtpHash: 1, otpExpiresAt: 1 } },
    { new: true, runValidators: true }
  );
  if (!updated) throw httpError(409, 'Pickup has already been verified or the code expired.');
  await notifyUser(booking.renter, {
    type: 'booking',
    title: booking.orderType === 'buy' ? 'Purchase handoff completed' : 'Rental picked up',
    message: booking.orderType === 'buy' ? 'Your purchased item handoff is complete.' : 'Pickup is verified. Record condition evidence in your booking details.',
    href: '/dashboard'
  });
  res.json({ booking: updated });
}));

router.post('/:id/return-request', requireAuth, asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id).select('+returnOtpHash +otpExpiresAt');
  if (!booking) throw httpError(404, 'Booking not found.');
  if (booking.orderType === 'buy') throw httpError(409, 'Purchased items do not require a return.');
  if (String(booking.renter) !== req.user.id) throw httpError(403, 'Only the renter can request a return handoff.');
  const canStartReturn = ['active', 'overdue'].includes(booking.status);
  const canRenewReturn = booking.status === 'return_requested' && booking.otpExpiresAt && booking.otpExpiresAt < new Date();
  if (!canStartReturn && !canRenewReturn) throw httpError(409, 'This booking cannot be returned in its current state.');
  if (!booking.returnEvidence?.urls?.length) throw httpError(409, 'Upload at least one return condition photo before requesting return.');
  const returnOtp = createOtp();
  const updated = await Booking.findOneAndUpdate(
    {
      _id: booking.id,
      renter: req.user.id,
      $or: [{ status: { $in: ['active', 'overdue'] } }, { status: 'return_requested', otpExpiresAt: { $lt: new Date() } }]
    },
    { $set: { status: 'return_requested', returnOtpHash: hashOtp(returnOtp), otpExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) } },
    { new: true, runValidators: true }
  );
  if (!updated) throw httpError(409, 'This booking cannot be returned in its current state.');
  await notifyUser(booking.owner, { type: 'booking', title: 'Return handoff requested', message: 'The renter is ready to return your item. Ask them for their return code.', href: '/dashboard#bookings' });
  await notifyUser(req.user.id, {
    type: 'booking',
    title: 'Return code generated',
    message: `Your return verification code is ${returnOtp}. Show it to the owner at handoff.`,
    href: '/dashboard#bookings',
    meta: { otp: returnOtp, otpLabel: 'Return Verification OTP' }
  });
  res.json({ message: 'Return handoff requested.', returnOtp });
}));

router.post('/:id/return', requireAuth, otpLimiter, asyncHandler(async (req, res) => {
  const { otp, note = '', inspectionOutcome = 'no_issue', damageNote = '' } = z.object({
    otp: z.string().regex(/^\d{6}$/),
    note: z.string().max(1000).optional().default(''),
    inspectionOutcome: z.enum(['no_issue', 'damage_reported']).optional().default('no_issue'),
    damageNote: z.string().trim().max(3000).optional().default('')
  }).parse(req.body);
  if (inspectionOutcome === 'damage_reported' && damageNote.length < 20) {
    throw httpError(400, 'Describe the damage or issue in at least 20 characters.');
  }
  const booking = await Booking.findById(req.params.id).select('+returnOtpHash +otpExpiresAt');
  if (!booking) throw httpError(404, 'Booking not found.');
  if (String(booking.owner) !== req.user.id) throw httpError(403, 'Only the listing owner can verify return.');
  if (booking.status !== 'return_requested' || !booking.returnOtpHash) throw httpError(409, 'A return handoff has not been requested.');
  if (!booking.returnEvidence?.urls?.length) throw httpError(409, 'A return condition photo is required before verifying return.');
  if (!booking.otpExpiresAt || booking.otpExpiresAt < new Date()) throw httpError(400, 'The return code has expired. Request a new handoff code.');
  if (!matchesOtp(booking.returnOtpHash, otp)) throw httpError(400, 'Return code is incorrect.');
  const returnedAt = new Date();
  const hasDamage = inspectionOutcome === 'damage_reported';

  if (!hasDamage) {
    const set = {
      status: 'completed',
      actualReturnedAt: returnedAt,
      returnInspection: {
        outcome: 'no_issue',
        note: note || 'Returned in good condition — no issues reported.',
        checkedAt: returnedAt
      },
      depositSettlement: {
        amountToOwner: 0,
        amountToRenter: booking.payment.depositAmount,
        note: 'Deposit returned after verified handoff with no issues.',
        settledAt: returnedAt
      },
      'payment.status': 'settled',
      returnEvidence: { note, submittedAt: returnedAt, urls: booking.returnEvidence?.urls || [] }
    };
    if (booking.recoveryCase?.openedAt) {
      set['recoveryCase.status'] = 'resolved';
      set['recoveryCase.resolution'] = 'Item returned and handoff verified.';
    }
    const updated = await Booking.findOneAndUpdate(
      { _id: booking.id, owner: req.user.id, status: 'return_requested', returnOtpHash: booking.returnOtpHash, otpExpiresAt: { $gte: returnedAt } },
      { $set: set, $unset: { returnOtpHash: 1, otpExpiresAt: 1 } },
      { new: true, runValidators: true }
    );
    if (!updated) throw httpError(409, 'Return has already been verified or the code expired.');
    await notifyUser(booking.renter, { type: 'booking', title: 'Rental complete', message: 'Return verified with no issues and your refundable deposit has been released.', href: '/dashboard' });
    return res.json({ booking: updated });
  }

  const session = await mongoose.startSession();
  let updated;
  let dispute;
  try {
    await session.withTransaction(async () => {
      const current = await Booking.findOne({
        _id: booking.id,
        owner: req.user.id,
        status: 'return_requested',
        returnOtpHash: booking.returnOtpHash,
        otpExpiresAt: { $gte: returnedAt }
      }).select('+returnOtpHash +otpExpiresAt').session(session);
      if (!current) throw httpError(409, 'Return has already been verified or the code expired.');
      [dispute] = await Dispute.create([{
        booking: current.id,
        openedBy: req.user.id,
        reason: damageNote,
        evidenceUrls: current.returnEvidence?.urls || []
      }], { session });
      current.status = 'disputed';
      current.actualReturnedAt = returnedAt;
      current.disputeId = dispute.id;
      current.returnInspection = { outcome: 'damage_reported', note: damageNote, checkedAt: returnedAt };
      current.returnEvidence = { note: damageNote, submittedAt: returnedAt, urls: current.returnEvidence?.urls || [] };
      current.returnOtpHash = undefined;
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
  await notifyUser(booking.renter, { type: 'dispute', title: 'Return inspected — issue reported', message: 'The owner reported an issue on return. An administrator will review the photos and settle the deposit.', href: '/dashboard' });
  res.json({ booking: updated, dispute });
}));

router.post('/:id/evidence/:phase', requireAuth, upload.single('image'), asyncHandler(async (req, res) => {
  const phase = z.enum(['pickup', 'return']).parse(req.params.phase);
  if (!req.file) throw httpError(400, 'An evidence image is required.');
  const booking = await Booking.findById(req.params.id);
  if (!booking) throw httpError(404, 'Booking not found.');
  if (![String(booking.renter), String(booking.owner)].includes(req.user.id)) throw httpError(403, 'This booking is private.');
  if (phase === 'pickup' && !['confirmed', 'active'].includes(booking.status)) throw httpError(409, 'Pickup evidence is only available during handoff.');
  if (phase === 'return' && !['active', 'return_requested', 'completed', 'overdue'].includes(booking.status)) throw httpError(409, 'Return evidence is only available during return handoff.');
  const image = await uploadImage(req.file.buffer, { folder: 'evidence', privateFile: true });
  const record = phase === 'pickup' ? booking.pickupEvidence : booking.returnEvidence;
  record.urls.push(image.url);
  record.submittedAt = new Date();
  await booking.save();
  res.status(201).json({ message: 'Private evidence uploaded.', url: image.url });
}));

router.post('/:id/disputes', requireAuth, asyncHandler(async (req, res) => {
  const { reason, evidenceUrls = [] } = z.object({
    reason: z.string().trim().min(20).max(3000),
    evidenceUrls: z.array(z.string().url().refine(isCloudinaryUrl, 'Evidence must be uploaded to configured Cloudinary storage.')).max(10).optional().default([])
  }).parse(req.body);
  const booking = await Booking.findById(req.params.id);
  if (!booking) throw httpError(404, 'Booking not found.');
  if (![String(booking.renter), String(booking.owner)].includes(req.user.id)) throw httpError(403, 'This booking is private.');
  if (!['active', 'return_requested', 'overdue', 'completed'].includes(booking.status)) throw httpError(409, 'This booking cannot be disputed in its current state.');
  if (booking.disputeId) throw httpError(409, 'A dispute has already been opened.');
  const session = await mongoose.startSession();
  let dispute;
  try {
    await session.withTransaction(async () => {
      const currentBooking = await Booking.findById(booking.id).session(session);
      if (!currentBooking || currentBooking.disputeId || !['active', 'return_requested', 'overdue', 'completed'].includes(currentBooking.status)) {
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
  await notifyUser(otherParty, { type: 'dispute', title: 'A rental dispute was opened', message: 'An administrator will review the case and evidence.', href: '/dashboard' });
  res.status(201).json({ dispute });
}));

router.post('/:id/reviews', requireAuth, asyncHandler(async (req, res) => {
  const { rating, comment = '' } = z.object({ rating: z.number().int().min(1).max(5), comment: z.string().max(1500).optional().default('') }).parse(req.body);
  const booking = await Booking.findById(req.params.id);
  if (!booking) throw httpError(404, 'Booking not found.');
  if (String(booking.renter) !== req.user.id) throw httpError(403, 'Only the renter can review this rental.');
  if (booking.status !== 'completed') throw httpError(409, 'Reviews are available after a verified completed rental.');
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
