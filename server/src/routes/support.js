import { Router } from 'express';
import { z } from 'zod';
import { SupportTicket } from '../models/SupportTicket.js';
import { Booking } from '../models/Booking.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { httpError } from '../middleware/errors.js';

const router = Router();
router.use(requireAuth);

router.get('/', asyncHandler(async (req, res) => {
  const tickets = await SupportTicket.find({ user: req.user.id }).sort({ createdAt: -1 }).limit(50);
  res.json({ tickets });
}));

router.post('/', asyncHandler(async (req, res) => {
  const { subject, message, bookingId } = z.object({
    subject: z.string().trim().min(4).max(160),
    message: z.string().trim().min(10).max(5000),
    bookingId: z.string().regex(/^[a-f\d]{24}$/i).optional()
  }).parse(req.body);
  if (bookingId && !await Booking.exists({ _id: bookingId, $or: [{ renter: req.user.id }, { owner: req.user.id }] })) {
    throw httpError(404, 'Related booking not found.');
  }
  const ticket = await SupportTicket.create({ user: req.user.id, subject, message, booking: bookingId });
  res.status(201).json({ ticket });
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const ticket = await SupportTicket.findOne({ _id: req.params.id, user: req.user.id });
  if (!ticket) throw httpError(404, 'Support ticket not found.');
  res.json({ ticket });
}));

export default router;
