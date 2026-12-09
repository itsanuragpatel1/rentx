import { Router } from 'express';
import { Notification } from '../models/Notification.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { httpError } from '../middleware/errors.js';

const router = Router();
router.use(requireAuth);

router.get('/', asyncHandler(async (req, res) => {
  const notifications = await Notification.find({ user: req.user.id }).sort({ createdAt: -1 }).limit(50);
  res.json({ notifications, unread: notifications.filter((item) => !item.readAt).length });
}));

router.patch('/:id/read', asyncHandler(async (req, res) => {
  const notification = await Notification.findOneAndUpdate(
    { _id: req.params.id, user: req.user.id, readAt: null },
    { $set: { readAt: new Date() } },
    { new: true }
  );
  if (!notification) throw httpError(404, 'Unread notification not found.');
  res.json({ notification });
}));

router.post('/read-all', asyncHandler(async (req, res) => {
  const result = await Notification.updateMany({ user: req.user.id, readAt: null }, { $set: { readAt: new Date() } });
  res.json({ updated: result.modifiedCount });
}));

export default router;
