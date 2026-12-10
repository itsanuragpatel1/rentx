import { Router } from 'express';
import mongoose from 'mongoose';
import { v2 as cloudinary } from 'cloudinary';
import { z } from 'zod';
import { Booking } from '../models/Booking.js';
import { Dispute } from '../models/Dispute.js';
import { Listing } from '../models/Listing.js';
import { Notification } from '../models/Notification.js';
import { SupportTicket } from '../models/SupportTicket.js';
import { User } from '../models/User.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { httpError } from '../middleware/errors.js';
import { formatINR } from '../services/emailTemplates.js';
import { notifyUser } from '../services/notifications.js';
import { emitBookingUpdate } from '../services/realtime.js';

const router = Router();
router.use(requireAuth, requireRole('admin'));

router.get('/metrics', asyncHandler(async (_req, res) => {
  const [users, listings, bookings, pendingListings, openDisputes, openTickets, openRecovery, activeDeliveries, revenue] = await Promise.all([
    User.countDocuments({ disabledAt: null }),
    Listing.countDocuments({ status: 'approved' }),
    Booking.countDocuments(),
    Listing.countDocuments({ status: 'pending' }),
    Dispute.countDocuments({ status: { $in: ['open', 'reviewing'] } }),
    SupportTicket.countDocuments({ status: { $ne: 'resolved' } }),
    Booking.countDocuments({ 'recoveryCase.status': 'open' }),
    Booking.countDocuments({ 'fulfillment.mode': 'delivery', status: { $nin: ['cancelled', 'returned', 'completed'] } }),
    Booking.aggregate([{ $match: { 'payment.status': { $in: ['paid', 'settled'] } } }, { $group: { _id: null, amount: { $sum: { $add: ['$payment.amount', '$payment.depositAmount'] } } } }])
  ]);
  res.json({ metrics: { users, listings, bookings, pendingListings, openDisputes, openTickets, openRecovery, activeDeliveries, simulatedPaymentVolume: revenue[0]?.amount || 0 } });
}));

router.get('/listings', asyncHandler(async (_req, res) => {
  const listings = await Listing.find({ status: 'pending' }).populate('owner', 'name email').sort({ createdAt: 1 });
  res.json({ listings });
}));

router.get('/recovery', asyncHandler(async (_req, res) => {
  const bookings = await Booking.find({ 'recoveryCase.openedAt': { $exists: true } })
    .populate('listing', 'title').populate('renter', 'name email').populate('owner', 'name email')
    .sort({ 'recoveryCase.openedAt': -1 }).limit(100);
  res.json({ bookings });
}));

router.patch('/listings/:id', asyncHandler(async (req, res) => {
  const { action, note = '' } = z.object({ action: z.enum(['approve', 'reject']), note: z.string().max(500).optional().default('') }).parse(req.body);
  const listing = await Listing.findById(req.params.id);
  if (!listing) throw httpError(404, 'Listing not found.');
  if (listing.status !== 'pending') throw httpError(409, 'This listing has already been reviewed.');
  listing.status = action === 'approve' ? 'approved' : 'rejected';
  listing.reviewNote = note;
  listing.reviewedAt = new Date();
  await listing.save();
  await notifyUser(listing.owner, {
    type: 'listing',
    title: action === 'approve' ? 'Your listing is live' : 'Your listing needs changes',
    message: action === 'approve' ? `${listing.title} is now visible in search.` : `${listing.title} was not approved.`,
    href: '/dashboard#list',
    meta: { status: listing.status, note, details: [['Listing', listing.title], ['City', listing.location?.city], ['Daily rent', formatINR(listing.pricePerDay)]] }
  });
  res.json({ listing });
}));

router.get('/kyc', asyncHandler(async (_req, res) => {
  const applicants = await User.find({ 'kyc.status': 'pending' }).select('name email kyc.status kyc.submittedAt +kyc.documentUrl +kyc.documentPublicId');
  res.json({ applicants: applicants.map((user) => ({
    id: user.id,
    name: user.name,
    email: user.email,
    submittedAt: user.kyc.submittedAt,
    documentUrl: user.kyc.documentPublicId
      ? cloudinary.url(user.kyc.documentPublicId, { secure: true, type: 'authenticated', sign_url: true, resource_type: 'image' })
      : user.kyc.documentUrl
  })) });
}));

router.patch('/kyc/:id', asyncHandler(async (req, res) => {
  const { action, note = '' } = z.object({ action: z.enum(['approve', 'reject']), note: z.string().max(500).optional().default('') }).parse(req.body);
  const user = await User.findById(req.params.id);
  if (!user || user.kyc.status !== 'pending') throw httpError(404, 'Pending KYC application not found.');
  user.kyc.status = action === 'approve' ? 'approved' : 'rejected';
  user.kyc.reviewerNote = note;
  user.kyc.reviewedAt = new Date();
  await user.save();
  await notifyUser(user.id, {
    type: 'kyc',
    title: action === 'approve' ? 'Identity verified' : 'Identity review needs attention',
    message: action === 'approve' ? 'Your identity check is approved. You can now rent, buy, and publish listings.' : 'Your identity submission needs another look before approval.',
    href: '/dashboard#identity',
    meta: { status: user.kyc.status, note }
  });
  res.json({ status: user.kyc.status });
}));

router.get('/disputes', asyncHandler(async (_req, res) => {
  const disputes = await Dispute.find({ status: { $in: ['open', 'reviewing'] } })
    .populate({ path: 'booking', populate: [{ path: 'listing', select: 'title pricePerDay deposit' }, { path: 'renter', select: 'name email' }, { path: 'owner', select: 'name email' }] })
    .populate('openedBy', 'name email').sort({ createdAt: 1 });
  res.json({ disputes });
}));

router.patch('/disputes/:id', asyncHandler(async (req, res) => {
  const { resolution, depositToOwner } = z.object({
    resolution: z.string().trim().min(20).max(3000),
    depositToOwner: z.number().min(0)
  }).parse(req.body);
  const session = await mongoose.startSession();
  let dispute;
  let booking;
  try {
    await session.withTransaction(async () => {
      dispute = await Dispute.findById(req.params.id).session(session);
      if (!dispute || dispute.status === 'resolved') throw httpError(404, 'Open dispute not found.');
      booking = await Booking.findById(dispute.booking).session(session);
      if (!booking) throw httpError(404, 'Related booking not found.');
      if (depositToOwner > booking.payment.depositAmount) throw httpError(400, 'Settlement cannot exceed the recorded deposit.');
      dispute.status = 'resolved';
      dispute.resolution = resolution;
      dispute.depositToOwner = depositToOwner;
      dispute.resolvedBy = req.user.id;
      dispute.resolvedAt = new Date();
      booking.status = 'completed';
      booking.actualReturnedAt = booking.actualReturnedAt || new Date();
      booking.payment.status = 'settled';
      booking.depositSettlement = {
        amountToOwner: depositToOwner,
        amountToRenter: booking.payment.depositAmount - depositToOwner,
        note: resolution,
        settledAt: new Date()
      };
      if (booking.recoveryCase?.openedAt) {
        booking.recoveryCase.status = 'resolved';
        booking.recoveryCase.resolution = resolution;
      }
      await dispute.save({ session });
      await booking.save({ session });
    });
  } finally {
    await session.endSession();
  }
  const disputeDetails = [
    ['Deposit to renter', formatINR(booking.depositSettlement.amountToRenter)],
    ['Deposit to owner', formatINR(booking.depositSettlement.amountToOwner)]
  ];
  await Promise.all([
    notifyUser(booking.renter, { type: 'dispute', title: 'Dispute resolved', message: resolution, href: '/dashboard#bookings', meta: { details: disputeDetails } }),
    notifyUser(booking.owner, { type: 'dispute', title: 'Dispute resolved', message: resolution, href: '/dashboard#bookings', meta: { details: disputeDetails } })
  ]);
  emitBookingUpdate(booking, 'dispute:resolved');
  res.json({ dispute, booking });
}));

router.get('/deliveries', asyncHandler(async (_req, res) => {
  const bookings = await Booking.find({ 'fulfillment.mode': 'delivery' })
    .populate('listing', 'title location images')
    .populate('renter', 'name email')
    .populate('owner', 'name email')
    .sort({ createdAt: -1 })
    .limit(100);
  res.json({ bookings });
}));

router.patch('/deliveries/:id', asyncHandler(async (req, res) => {
  const { trackingStatus, trackingCode = '', courierName = '', trackingNote = '' } = z.object({
    trackingStatus: z.enum(['pending_dispatch', 'pickup_scheduled', 'out_for_delivery', 'delivered', 'return_pickup_scheduled', 'returned']),
    trackingCode: z.string().trim().max(80).optional().default(''),
    courierName: z.string().trim().max(120).optional().default(''),
    trackingNote: z.string().trim().max(500).optional().default('')
  }).parse(req.body);
  const booking = await Booking.findById(req.params.id);
  if (!booking) throw httpError(404, 'Booking not found.');
  if (booking.fulfillment?.mode !== 'delivery') {
    throw httpError(409, 'Tracking updates apply only to delivery bookings.');
  }
  booking.fulfillment.trackingStatus = trackingStatus;
  if (trackingCode) booking.fulfillment.trackingCode = trackingCode;
  booking.fulfillment.courierName = courierName;
  booking.fulfillment.trackingNote = trackingNote;
  booking.fulfillment.updatedAt = new Date();
  await booking.save();
  const statusLabel = trackingStatus.replaceAll('_', ' ');
  const codeText = booking.fulfillment.trackingCode ? ` (Tracking ID: ${booking.fulfillment.trackingCode})` : '';
  const deliveryDetails = [
    ['Tracking status', statusLabel],
    ['Tracking ID', booking.fulfillment.trackingCode],
    ['Courier / Rider', booking.fulfillment.courierName],
    ['Pickup location', booking.fulfillment.pickupAddress],
    ['Drop location', booking.fulfillment.dropAddress]
  ];
  await Promise.all([
    notifyUser(booking.renter, {
      type: 'booking',
      title: `Delivery update: ${statusLabel}`,
      message: `${trackingNote || `Your delivery status is now ${statusLabel}.`}${codeText}`,
      href: '/dashboard#bookings',
      meta: { details: deliveryDetails }
    }),
    notifyUser(booking.owner, {
      type: 'booking',
      title: `Logistics update: ${statusLabel}`,
      message: `${trackingNote || `Pickup & drop status is now ${statusLabel}.`}${codeText}`,
      href: '/dashboard#bookings',
      meta: { details: deliveryDetails }
    })
  ]);
  emitBookingUpdate(booking, 'delivery:updated');
  res.json({ booking });
}));

router.get('/support', asyncHandler(async (_req, res) => {
  const tickets = await SupportTicket.find({ status: { $ne: 'resolved' } }).populate('user', 'name email').populate('booking', 'status startAt endAt').sort({ createdAt: 1 });
  res.json({ tickets });
}));

router.patch('/support/:id', asyncHandler(async (req, res) => {
  const { response, status } = z.object({
    response: z.string().trim().min(1).max(5000),
    status: z.enum(['in_progress', 'resolved'])
  }).parse(req.body);
  const ticket = await SupportTicket.findById(req.params.id);
  if (!ticket) throw httpError(404, 'Support ticket not found.');
  ticket.response = response;
  ticket.status = status;
  ticket.respondedBy = req.user.id;
  await ticket.save();
  await notifyUser(ticket.user, { type: 'support', title: `Support replied: ${ticket.subject}`, message: response, href: '/dashboard' });
  res.json({ ticket });
}));

router.patch('/users/:id/status', asyncHandler(async (req, res) => {
  const { disabled } = z.object({ disabled: z.boolean() }).parse(req.body);
  const user = await User.findById(req.params.id);
  if (!user) throw httpError(404, 'User not found.');
  if (user.roles.includes('admin')) throw httpError(403, 'Administrator access cannot be changed here.');
  user.disabledAt = disabled ? new Date() : undefined;
  await user.save();
  res.json({ id: user.id, disabled: Boolean(user.disabledAt) });
}));

export default router;
