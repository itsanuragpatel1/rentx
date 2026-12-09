import { Notification } from '../models/Notification.js';
import { User } from '../models/User.js';
import { sendEmail } from './mailer.js';

export async function notifyUser(userId, { type, title, message, href }) {
  const notification = await Notification.create({ user: userId, type, title, message, href });
  const user = await User.findById(userId).select('email');
  if (user) {
    try {
      await sendEmail({ to: user.email, subject: title, text: message });
    } catch (error) {
      console.error(`Email notification failed for ${user.email}:`, error.message);
    }
  }
  return notification;
}
