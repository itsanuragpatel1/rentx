import { env } from '../config/env.js';
import { Notification } from '../models/Notification.js';
import { User } from '../models/User.js';
import { buildNotificationEmail } from './emailTemplates.js';
import { sendEmail } from './mailer.js';

export async function notifyUser(userId, { type, title, message, href, meta }) {
  const notification = await Notification.create({ user: userId, type, title, message, href });
  const user = await User.findById(userId).select('name email');
  if (user) {
    try {
      const rendered = buildNotificationEmail({
        recipientName: user.name,
        type,
        title,
        message,
        href: href || '/dashboard',
        clientUrl: env.CLIENT_URL,
        meta
      });
      await sendEmail({
        to: user.email,
        subject: rendered.subject,
        text: rendered.text,
        html: rendered.html
      });
    } catch (error) {
      console.error(`Email notification failed for ${user.email}:`, error.message);
    }
  }
  return notification;
}
