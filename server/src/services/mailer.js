import nodemailer from 'nodemailer';
import { env, hasSmtp } from '../config/env.js';
import { httpError } from '../middleware/errors.js';

let transporter;

function getTransporter() {
  if (!hasSmtp) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASS }
    });
  }
  return transporter;
}

export async function sendEmail({ to, subject, text, html, developmentLog = true }) {
  const mailer = getTransporter();
  if (!mailer) {
    if (env.NODE_ENV === 'development') {
      if (developmentLog) console.info(`[email not configured] To: ${to} | ${subject}\n${text}`);
      return false;
    }
    throw httpError(503, 'Email delivery is not configured. Set SMTP_HOST, SMTP_USER, and SMTP_PASS.');
  }
  await mailer.sendMail({
    from: env.SMTP_FROM,
    to,
    subject,
    text,
    ...(html ? { html } : {})
  });
  return true;
}
