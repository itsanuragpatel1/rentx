import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildNotificationEmail,
  buildOtpEmail,
  formatINR
} from '../src/services/emailTemplates.js';

test('OTP email builds HTML and plain text with escaped content and code block', () => {
  const result = buildOtpEmail({
    name: 'Anurag <Admin>',
    code: '482910',
    purpose: 'verification',
    expiresMinutes: 10,
    clientUrl: 'https://rentx.example'
  });
  assert.match(result.subject, /Verify your RentX email/i);
  assert.match(result.text, /482910/);
  assert.match(result.html, /482910/);
  assert.match(result.html, /Anurag/);
  assert.equal(result.html.includes('<Admin>'), false);
  assert.match(result.html, /https:\/\/rentx\.example\/login/);
});

test('Booking notification email renders structured summary table and handoff OTP block', () => {
  const result = buildNotificationEmail({
    recipientName: 'Priya Nair',
    type: 'booking',
    title: 'Booking confirmed',
    message: 'Your pickup verification code is 918273.',
    href: '/dashboard#bookings',
    clientUrl: 'https://rentx.example',
    meta: {
      orderType: 'rent',
      otp: '918273',
      otpLabel: 'Pickup Verification OTP',
      details: [
        ['Item', 'Sony Alpha Camera'],
        ['Total rent + delivery', formatINR(1549)]
      ]
    }
  });
  assert.match(result.html, /918273/);
  assert.match(result.html, /Sony Alpha Camera/);
  assert.match(result.html, /₹1,549/);
  assert.match(result.html, /Open Order Timeline/);
});

test('Review and alert email templates render distinct badges and reviewer notes', () => {
  const kycEmail = buildNotificationEmail({
    recipientName: 'Rohan',
    type: 'kyc',
    title: 'Identity review needs attention',
    message: 'Please re-upload your ID.',
    clientUrl: 'https://rentx.example',
    meta: { status: 'rejected', note: 'Photo was blurry' }
  });
  assert.match(kycEmail.html, /ID Review/);
  assert.match(kycEmail.html, /Photo was blurry/);

  const supportEmail = buildNotificationEmail({
    recipientName: 'Rohan',
    type: 'support',
    title: 'Support replied: Deposit question',
    message: 'Your deposit was released today.',
    clientUrl: 'https://rentx.example'
  });
  assert.match(supportEmail.html, /Support Reply/);
  assert.match(supportEmail.html, /Your deposit was released today\./);
});
