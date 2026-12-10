const TONES = {
  lime: { bg: '#c8f05d', text: '#1e221d' },
  success: { bg: '#eaf3d8', text: '#3d5912' },
  warning: { bg: '#fff1d4', text: '#7e5812' },
  danger: { bg: '#ffeae5', text: '#a13a26' },
  neutral: { bg: '#eef0eb', text: '#3e453b' }
};

export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function formatINR(amount) {
  return `₹${Number(amount || 0).toLocaleString('en-IN')}`;
}

function buildUrl(clientUrl, href = '/dashboard') {
  const base = String(clientUrl || 'http://localhost:5173').replace(/\/+$/, '');
  const path = href.startsWith('/') ? href : `/${href}`;
  return `${base}${path}`;
}

function renderBaseLayout({
  preheader = '',
  badge = 'Notification',
  badgeTone = 'lime',
  heading,
  recipientName = '',
  introHtml,
  bodyHtml = '',
  ctaLabel,
  ctaUrl,
  clientUrl,
  footerNote = 'This is an automated message from RentX. Please do not reply directly unless instructed.'
}) {
  const tone = TONES[badgeTone] || TONES.lime;
  const safeName = recipientName ? escapeHtml(recipientName.split(' ')[0]) : '';
  const dashboardUrl = buildUrl(clientUrl, '/dashboard');
  const supportUrl = buildUrl(clientUrl, '/support');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(heading)}</title>
  <style>
    @media only screen and (max-width: 620px) {
      .email-container { width: 100% !important; }
      .email-pad { padding: 22px 18px !important; }
      .otp-digits { font-size: 26px !important; letter-spacing: 6px !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background-color:#f3f5ef;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;color:#1e221d;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;">${escapeHtml(preheader)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f3f5ef;padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" class="email-container" style="width:600px;max-width:600px;background-color:#ffffff;border:1px solid #dce2d2;border-radius:14px;overflow:hidden;">
          <!-- Header -->
          <tr>
            <td style="background-color:#1e221d;padding:18px 28px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td valign="middle">
                    <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td style="width:30px;height:30px;background-color:#c8f05d;border-radius:8px;text-align:center;vertical-align:middle;font-family:Georgia,'Times New Roman',serif;font-size:19px;font-weight:700;color:#1e221d;">R</td>
                        <td style="padding-left:10px;font-size:17px;font-weight:700;color:#ffffff;letter-spacing:-0.3px;">RentX</td>
                      </tr>
                    </table>
                  </td>
                  <td align="right" valign="middle">
                    <span style="display:inline-block;padding:5px 11px;border-radius:999px;background-color:${tone.bg};color:${tone.text};font-size:11px;font-weight:700;letter-spacing:0.3px;text-transform:uppercase;">${escapeHtml(badge)}</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td class="email-pad" style="padding:30px 28px 26px;">
              ${safeName ? `<p style="margin:0 0 8px;font-size:14px;font-weight:600;color:#586054;">Hi ${safeName},</p>` : ''}
              <h1 style="margin:0 0 14px;font-size:23px;line-height:1.25;font-weight:800;color:#1e221d;letter-spacing:-0.4px;">${escapeHtml(heading)}</h1>
              <div style="margin:0 0 20px;font-size:15px;line-height:1.65;color:#424a3f;">${introHtml}</div>

              ${bodyHtml}

              ${ctaLabel && ctaUrl ? `
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:24px;">
                <tr>
                  <td style="border-radius:8px;background-color:#1e221d;">
                    <a href="${escapeHtml(ctaUrl)}" target="_blank" rel="noreferrer" style="display:inline-block;padding:13px 22px;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:8px;">${escapeHtml(ctaLabel)} &rarr;</a>
                  </td>
                </tr>
              </table>` : ''}
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color:#f8faf4;border-top:1px solid #e6ebde;padding:18px 28px;">
              <p style="margin:0 0 8px;font-size:12px;line-height:1.5;color:#586054;">
                <strong>RentX</strong> &middot; Verified peer-to-peer rentals &amp; resale across India
              </p>
              <p style="margin:0 0 8px;font-size:12px;line-height:1.5;color:#586054;">
                <a href="${escapeHtml(dashboardUrl)}" style="color:#465f1d;font-weight:600;text-decoration:none;">Dashboard</a>
                &nbsp;&middot;&nbsp;
                <a href="${escapeHtml(supportUrl)}" style="color:#465f1d;font-weight:600;text-decoration:none;">Help &amp; Support</a>
              </p>
              <p style="margin:0;font-size:11px;line-height:1.5;color:#727a6e;">${escapeHtml(footerNote)}</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function renderDetailsTable(details = []) {
  const rows = details.filter(([, val]) => val !== undefined && val !== null && String(val).trim() !== '');
  if (!rows.length) return '';
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:18px 0;border:1px solid #e2e7da;border-radius:10px;border-collapse:separate;overflow:hidden;background-color:#fafbf8;">
    ${rows.map(([label, value], index) => `
    <tr>
      <td style="padding:10px 14px;font-size:13px;font-weight:600;color:#5a6256;border-top:${index === 0 ? '0' : '1px solid #ebefe5'};width:38%;vertical-align:top;">${escapeHtml(label)}</td>
      <td style="padding:10px 14px;font-size:13px;font-weight:600;color:#1e221d;border-top:${index === 0 ? '0' : '1px solid #ebefe5'};text-align:right;vertical-align:top;">${escapeHtml(value)}</td>
    </tr>`).join('')}
  </table>`;
}

function renderOtpCard(code, label = 'Verification Code', note = '') {
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:18px 0;background-color:#f3f7eb;border:1px dashed #89ab3c;border-radius:12px;">
    <tr>
      <td align="center" style="padding:20px 18px;">
        <div style="font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#4a631c;margin-bottom:8px;">${escapeHtml(label)}</div>
        <div class="otp-digits" style="font-family:'Courier New',Courier,monospace;font-size:32px;font-weight:800;letter-spacing:8px;color:#1e221d;line-height:1.2;">${escapeHtml(code)}</div>
        ${note ? `<div style="margin-top:10px;font-size:12px;color:#525c4b;">${escapeHtml(note)}</div>` : ''}
      </td>
    </tr>
  </table>`;
}

function renderCallout(text, tone = 'neutral') {
  const styles = {
    neutral: 'background-color:#f5f7f2;border-left:4px solid #718837;color:#3d4539;',
    warning: 'background-color:#fff8e6;border-left:4px solid #c9901c;color:#5c4312;',
    danger: 'background-color:#fff2ef;border-left:4px solid #cf4d36;color:#722518;'
  }[tone] || 'background-color:#f5f7f2;border-left:4px solid #718837;color:#3d4539;';
  return `<div style="margin:16px 0;padding:13px 15px;border-radius:6px;font-size:13px;line-height:1.55;${styles}">${escapeHtml(text)}</div>`;
}

/**
 * Format 1: Email verification / passwordless login OTP template.
 */
export function buildOtpEmail({ name = '', code, purpose = 'verification', expiresMinutes = 10, clientUrl }) {
  const isLogin = purpose === 'login';
  const subject = isLogin ? 'Your RentX sign-in code' : 'Verify your RentX email address';
  const heading = isLogin ? 'Sign in to your account' : 'Verify your email address';
  const introText = isLogin
    ? 'Use the one-time security code below to finish signing in to RentX.'
    : 'Welcome to RentX. Enter the verification code below to activate your account.';

  const text = [
    name ? `Hi ${name.split(' ')[0]},` : 'Hello,',
    '',
    introText,
    '',
    `Your verification code: ${code}`,
    `This code expires in ${expiresMinutes} minutes.`,
    '',
    'If you did not request this code, you can safely ignore this email.'
  ].join('\n');

  const bodyHtml = [
    renderOtpCard(code, isLogin ? 'One-Time Sign-In Code' : 'Email Verification Code', `Expires in ${expiresMinutes} minutes`),
    renderCallout('Never share this code with anyone. RentX support will never ask for your account OTP.', 'warning')
  ].join('');

  const html = renderBaseLayout({
    preheader: `Your RentX code is ${code} (expires in ${expiresMinutes} minutes).`,
    badge: isLogin ? 'Sign-In OTP' : 'Verify Email',
    badgeTone: 'lime',
    heading,
    recipientName: name,
    introHtml: `<p style="margin:0;">${escapeHtml(introText)}</p>`,
    bodyHtml,
    ctaLabel: isLogin ? 'Open RentX' : 'Continue verification',
    ctaUrl: buildUrl(clientUrl, '/login'),
    clientUrl
  });

  return { subject, text, html };
}

/**
 * Format 2: Booking, Buy Now, Handoff OTP & Delivery Logistics email template.
 */
export function buildBookingEmail({ recipientName = '', title, message, href = '/dashboard', clientUrl, meta = {} }) {
  const details = Array.isArray(meta.details) ? meta.details : [];
  const extractedOtp = meta.otp || (message.match(/\b(\d{6})\b/)?.[1] ?? null);
  const isTracking = /delivery|logistics/i.test(title);
  const isCancelledOrDeclined = /cancel|decline/i.test(title);
  const badgeTone = isCancelledOrDeclined ? 'warning' : isTracking ? 'neutral' : 'lime';
  const badge = isTracking ? 'Delivery Update' : meta.orderType === 'buy' ? 'Buy Now Order' : 'Booking Update';

  const bodyParts = [];
  if (extractedOtp) {
    bodyParts.push(renderOtpCard(
      extractedOtp,
      meta.otpLabel || 'Handoff Verification OTP',
      meta.otpNote || 'Share this 6-digit code only at physical handoff.'
    ));
  }
  if (details.length) {
    bodyParts.push(renderDetailsTable(details));
  }
  if (meta.note) {
    bodyParts.push(renderCallout(meta.note, 'neutral'));
  }

  const textLines = [
    recipientName ? `Hi ${recipientName.split(' ')[0]},` : 'Hello,',
    '',
    title,
    message,
    ...details.map(([k, v]) => `- ${k}: ${v}`),
    '',
    `View in Dashboard: ${buildUrl(clientUrl, href)}`
  ];

  const html = renderBaseLayout({
    preheader: message,
    badge,
    badgeTone,
    heading: title,
    recipientName,
    introHtml: `<p style="margin:0;">${escapeHtml(message)}</p>`,
    bodyHtml: bodyParts.join(''),
    ctaLabel: meta.ctaLabel || 'Open Order Timeline',
    ctaUrl: buildUrl(clientUrl, href),
    clientUrl
  });

  return { subject: title, text: textLines.join('\n'), html };
}

/**
 * Format 3: Listing approval & Identity (KYC) review email template.
 */
export function buildReviewEmail({ recipientName = '', type, title, message, href = '/dashboard', clientUrl, meta = {} }) {
  const isApproved = /live|verified|approved/i.test(title) || meta.status === 'approved';
  const isActionNeeded = /changes|attention|rejected/i.test(title) || meta.status === 'rejected';
  const badgeTone = isApproved ? 'success' : isActionNeeded ? 'danger' : 'warning';
  const badge = type === 'kyc'
    ? (isApproved ? 'ID Verified' : 'ID Review')
    : (isApproved ? 'Listing Live' : 'Listing Review');

  const bodyParts = [];
  if (Array.isArray(meta.details) && meta.details.length) {
    bodyParts.push(renderDetailsTable(meta.details));
  }
  if (meta.note) {
    bodyParts.push(renderCallout(`Reviewer note: ${meta.note}`, isActionNeeded ? 'danger' : 'neutral'));
  }

  const html = renderBaseLayout({
    preheader: message,
    badge,
    badgeTone,
    heading: title,
    recipientName,
    introHtml: `<p style="margin:0;">${escapeHtml(message)}</p>`,
    bodyHtml: bodyParts.join(''),
    ctaLabel: type === 'kyc' ? 'View Identity Status' : 'Manage My Listings',
    ctaUrl: buildUrl(clientUrl, type === 'kyc' ? '/dashboard#identity' : '/dashboard#list'),
    clientUrl
  });

  const text = `${recipientName ? `Hi ${recipientName.split(' ')[0]},\n\n` : ''}${title}\n${message}\n\nManage in Dashboard: ${buildUrl(clientUrl, href)}`;
  return { subject: title, text, html };
}

/**
 * Format 4: Dispute, Overdue Recovery & Support Ticket email template.
 */
export function buildSupportOrAlertEmail({ recipientName = '', type, title, message, href = '/dashboard', clientUrl, meta = {} }) {
  const isSupport = type === 'support';
  const isResolved = /resolved/i.test(title);
  const badgeTone = isSupport ? 'lime' : isResolved ? 'success' : 'danger';
  const badge = isSupport ? 'Support Reply' : type === 'recovery' ? 'Overdue Alert' : 'Dispute Update';

  const bodyParts = [];
  if (isSupport) {
    bodyParts.push(renderCallout(message, 'neutral'));
  }
  if (Array.isArray(meta.details) && meta.details.length) {
    bodyParts.push(renderDetailsTable(meta.details));
  }
  if (meta.note) {
    bodyParts.push(renderCallout(meta.note, isResolved ? 'neutral' : 'warning'));
  }

  const introHtml = isSupport
    ? `<p style="margin:0;">Our support team replied to your ticket. See their response below:</p>`
    : `<p style="margin:0;">${escapeHtml(message)}</p>`;

  const html = renderBaseLayout({
    preheader: message,
    badge,
    badgeTone,
    heading: title,
    recipientName,
    introHtml,
    bodyHtml: bodyParts.join(''),
    ctaLabel: isSupport ? 'View Support Tickets' : 'Open Dashboard',
    ctaUrl: buildUrl(clientUrl, isSupport ? '/support' : href),
    clientUrl
  });

  const text = `${recipientName ? `Hi ${recipientName.split(' ')[0]},\n\n` : ''}${title}\n${message}\n\nOpen RentX: ${buildUrl(clientUrl, href)}`;
  return { subject: title, text, html };
}

/**
 * Dispatch notification payload to the matching HTML + plain-text email format.
 */
export function buildNotificationEmail(payload) {
  const { type } = payload;
  if (type === 'listing' || type === 'kyc') return buildReviewEmail(payload);
  if (type === 'dispute' || type === 'recovery' || type === 'support') return buildSupportOrAlertEmail(payload);
  return buildBookingEmail(payload);
}
