import cron from 'node-cron';
import { env } from '../config/env.js';
import { Booking } from '../models/Booking.js';
import { notifyUser } from './notifications.js';

export function scheduleOverdueChecks() {
  if (!cron.validate(env.OVERDUE_CHECK_CRON)) throw new Error('OVERDUE_CHECK_CRON is not a valid cron expression.');
  cron.schedule(env.OVERDUE_CHECK_CRON, async () => {
    try {
      const overdue = await Booking.find({
        status: { $in: ['active', 'return_requested'] },
        endAt: { $lt: new Date() },
        'recoveryCase.openedAt': { $exists: false }
      }).select('_id renter owner endAt status');
      for (const booking of overdue) {
        const nextStatus = booking.status === 'active' ? 'overdue' : 'return_requested';
        const updated = await Booking.findOneAndUpdate(
          { _id: booking._id, status: booking.status, 'recoveryCase.openedAt': { $exists: false } },
          { $set: { status: nextStatus, 'recoveryCase.openedAt': new Date(), 'recoveryCase.status': 'open' } },
          { new: true }
        );
        if (updated) {
          await Promise.all([
            notifyUser(booking.owner, { type: 'recovery', title: 'Rental return is overdue', message: 'A rental has passed its return time. Review the recovery case in your dashboard.', href: '/dashboard' }),
            notifyUser(booking.renter, { type: 'recovery', title: 'Rental return is overdue', message: 'Please contact the owner and resolve your overdue rental.', href: '/dashboard' })
          ]);
        }
      }
    } catch (error) {
      console.error('Overdue booking check failed:', error);
    }
  });
}
