import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { randomBytes, randomInt, createHash, timingSafeEqual } from 'node:crypto';
import { env, hasGoogleOAuth } from '../config/env.js';
import { User } from '../models/User.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { requireAuth, createToken } from '../middleware/auth.js';
import { httpError } from '../middleware/errors.js';
import { buildOtpEmail } from '../services/emailTemplates.js';
import { sendEmail } from '../services/mailer.js';
import { uploadImage } from '../services/uploads.js';
import multer from 'multer';
import { z } from 'zod';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 }, fileFilter: (_req, file, done) => {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) return done(httpError(400, 'Upload a JPEG, PNG, or WebP image.'));
  done(null, true);
} });
const credentialsSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  password: z.string().min(8).max(128)
});
const emailSchema = z.string().trim().email().max(254).transform((email) => email.toLowerCase());

function hashCode(value) {
  return createHash('sha256').update(value).digest('hex');
}

function makeOtp() {
  return String(randomInt(100000, 1000000));
}

function getOAuthCookie(req) {
  const cookie = (req.get('cookie') || '').split(';').map((part) => part.trim()).find((part) => part.startsWith('google_oauth_state='));
  return cookie?.slice('google_oauth_state='.length);
}

function clearOAuthCookie(res) {
  const secure = env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `google_oauth_state=; HttpOnly; SameSite=Lax; Path=/api/auth/google/callback; Max-Age=0${secure}`);
}

async function sendOtp(user, purpose = 'verification') {
  const code = makeOtp();
  user.otpHash = hashCode(code);
  user.otpExpiresAt = new Date(Date.now() + env.OTP_EXPIRES_MINUTES * 60 * 1000);
  await user.save();
  try {
    const emailContent = buildOtpEmail({
      name: user.name,
      code,
      purpose,
      expiresMinutes: env.OTP_EXPIRES_MINUTES,
      clientUrl: env.CLIENT_URL
    });
    await sendEmail({
      to: user.email,
      subject: emailContent.subject,
      text: emailContent.text,
      html: emailContent.html,
      developmentLog: false
    });
  } catch (error) {
    if (env.NODE_ENV !== 'development') throw error;
    console.warn('[email delivery failed] OTP remains available in the development server console.');
  }
  if (env.NODE_ENV === 'development') console.info(`[RentX development OTP] ${user.email}: ${code}`);
  return code;
}

router.post('/register', asyncHandler(async (req, res) => {
  const data = credentialsSchema.parse(req.body);
  if (await User.exists({ email: data.email.toLowerCase() })) throw httpError(409, 'An account already exists for that email.');
  const user = await User.create({
    name: data.name,
    email: data.email,
    passwordHash: await bcrypt.hash(data.password, 12),
    roles: ['renter', 'owner']
  });
  const code = await sendOtp(user);
  res.status(201).json({
    message: 'Your account is ready. Verify your email to sign in.',
    ...(env.NODE_ENV === 'development' ? { developmentOtp: code } : {})
  });
}));

router.post('/otp/resend', asyncHandler(async (req, res) => {
  const email = emailSchema.parse(req.body.email);
  const user = await User.findOne({ email }).select('+otpHash +otpExpiresAt');
  if (!user || user.emailVerifiedAt) return res.json({ message: 'If verification is needed, a new code has been sent.' });
  const code = await sendOtp(user);
  res.json({ message: 'If verification is needed, a new code has been sent.', ...(env.NODE_ENV === 'development' ? { developmentOtp: code } : {}) });
}));

router.post('/otp/verify', asyncHandler(async (req, res) => {
  const { email, code } = z.object({ email: emailSchema, code: z.string().regex(/^\d{6}$/) }).parse(req.body);
  const user = await User.findOne({ email }).select('+otpHash +otpExpiresAt');
  if (!user?.otpHash || !user.otpExpiresAt || user.otpExpiresAt < new Date()) throw httpError(400, 'The verification code is invalid or expired.');
  const expected = Buffer.from(user.otpHash, 'hex');
  const received = Buffer.from(hashCode(code), 'hex');
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) throw httpError(400, 'The verification code is invalid or expired.');
  user.emailVerifiedAt = new Date();
  user.otpHash = undefined;
  user.otpExpiresAt = undefined;
  await user.save();
  res.json({ token: createToken(user), user });
}));

router.post('/otp/login', asyncHandler(async (req, res) => {
  const email = emailSchema.parse(req.body.email);
  const user = await User.findOne({ email, emailVerifiedAt: { $exists: true }, disabledAt: null }).select('+otpHash +otpExpiresAt');
  if (!user) return res.json({ message: 'If that account is eligible, a sign-in code has been sent.' });
  const code = await sendOtp(user, 'login');
  res.json({ message: 'If that account is eligible, a sign-in code has been sent.', ...(env.NODE_ENV === 'development' ? { developmentOtp: code } : {}) });
}));

router.post('/otp/login/verify', asyncHandler(async (req, res) => {
  const { email, code } = z.object({ email: emailSchema, code: z.string().regex(/^\d{6}$/) }).parse(req.body);
  const user = await User.findOne({ email, emailVerifiedAt: { $exists: true }, disabledAt: null }).select('+otpHash +otpExpiresAt');
  if (!user?.otpHash || !user.otpExpiresAt || user.otpExpiresAt < new Date()) throw httpError(400, 'The sign-in code is invalid or expired.');
  const expected = Buffer.from(user.otpHash, 'hex');
  const received = Buffer.from(hashCode(code), 'hex');
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) throw httpError(400, 'The sign-in code is invalid or expired.');
  user.otpHash = undefined;
  user.otpExpiresAt = undefined;
  await user.save();
  res.json({ token: createToken(user), user });
}));

router.post('/login', asyncHandler(async (req, res) => {
  const { email, password } = z.object({ email: emailSchema, password: z.string().min(1) }).parse(req.body);
  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user?.passwordHash || !(await bcrypt.compare(password, user.passwordHash))) throw httpError(401, 'Email or password is incorrect.');
  if (!user.emailVerifiedAt) throw httpError(403, 'Verify your email before signing in.');
  if (user.disabledAt) throw httpError(403, 'This account has been disabled.');
  res.json({ token: createToken(user), user });
}));

router.post('/admin/login', asyncHandler(async (req, res) => {
  const { email, password } = z.object({ email: emailSchema, password: z.string().min(1) }).parse(req.body);
  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user?.passwordHash || !(await bcrypt.compare(password, user.passwordHash))) throw httpError(401, 'Email or password is incorrect.');
  if (!user.roles.includes('admin')) throw httpError(403, 'Administrator privileges are required for this console.');
  if (!user.emailVerifiedAt) throw httpError(403, 'Verify your email before signing in.');
  if (user.disabledAt) throw httpError(403, 'This account has been disabled.');
  res.json({ token: createToken(user), user });
}));

router.get('/me', requireAuth, (req, res) => res.json({ user: req.user }));

router.post('/admin/bootstrap', asyncHandler(async (req, res) => {
  if (!env.ADMIN_BOOTSTRAP_KEY) throw httpError(503, 'Admin bootstrap is disabled. Configure ADMIN_BOOTSTRAP_KEY for one-time setup.');
  const { key, name, email, password } = z.object({
    key: z.string().min(1),
    name: z.string().trim().min(2).max(100),
    email: emailSchema,
    password: z.string().min(12).max(128)
  }).parse(req.body);
  const supplied = Buffer.from(createHash('sha256').update(key).digest());
  const expected = Buffer.from(createHash('sha256').update(env.ADMIN_BOOTSTRAP_KEY).digest());
  if (!timingSafeEqual(supplied, expected)) throw httpError(403, 'Invalid bootstrap key.');
  if (await User.exists({ roles: 'admin' })) throw httpError(409, 'An administrator already exists; bootstrap is closed.');
  const user = await User.create({
    name,
    email,
    passwordHash: await bcrypt.hash(password, 12),
    roles: ['admin', 'renter', 'owner'],
    adminSlot: 'primary',
    emailVerifiedAt: new Date()
  });
  res.status(201).json({ token: createToken(user), user });
}));

router.get('/google', (req, res) => {
  if (!hasGoogleOAuth) return res.redirect(`${env.CLIENT_URL}/login?error=google_unavailable`);
  const state = randomBytes(32).toString('hex');
  const secure = env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `google_oauth_state=${state}; HttpOnly; SameSite=Lax; Path=/api/auth/google/callback; Max-Age=600${secure}`);
  const authorizeUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authorizeUrl.search = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: env.GOOGLE_CALLBACK_URL,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account'
  }).toString();
  res.redirect(authorizeUrl.toString());
});

router.get('/google/callback', asyncHandler(async (req, res) => {
  if (!hasGoogleOAuth) return res.redirect(`${env.CLIENT_URL}/login?error=google_unavailable`);
  const state = typeof req.query.state === 'string' ? req.query.state : '';
  const cookieState = getOAuthCookie(req) || '';
  clearOAuthCookie(res);
  if (typeof req.query.error === 'string' || typeof req.query.code !== 'string'
      || !/^[a-f\d]{64}$/i.test(state) || !/^[a-f\d]{64}$/i.test(cookieState)
      || !timingSafeEqual(Buffer.from(state), Buffer.from(cookieState))) {
    return res.redirect(`${env.CLIENT_URL}/login?error=google_failed`);
  }
  try {
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: req.query.code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: env.GOOGLE_CALLBACK_URL,
        grant_type: 'authorization_code'
      }),
      signal: AbortSignal.timeout(10000)
    });
    if (!tokenResponse.ok) throw new Error('Google token exchange failed.');
    const tokenData = await tokenResponse.json();
    const profileResponse = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
      signal: AbortSignal.timeout(10000)
    });
    if (!profileResponse.ok) throw new Error('Google profile request failed.');
    const profile = await profileResponse.json();
    if (profile.email_verified !== true || typeof profile.email !== 'string' || typeof profile.sub !== 'string') {
      throw new Error('Google did not provide a verified email address.');
    }
    const email = profile.email.toLowerCase();
    let user = await User.findOne({ $or: [{ googleId: profile.sub }, { email }] });
    if (!user) {
      user = await User.create({
        name: profile.name || email.split('@')[0],
        email,
        googleId: profile.sub,
        emailVerifiedAt: new Date(),
        avatarUrl: profile.picture
      });
    } else {
      if (user.disabledAt) return res.redirect(`${env.CLIENT_URL}/login?error=google_failed`);
      if (!user.googleId) user.googleId = profile.sub;
      if (!user.emailVerifiedAt) user.emailVerifiedAt = new Date();
      await user.save();
    }
    const token = createToken(user);
    res.redirect(`${env.CLIENT_URL}/auth/callback#token=${encodeURIComponent(token)}`);
  } catch (error) {
    console.error('Google OAuth failed:', error.message);
    res.redirect(`${env.CLIENT_URL}/login?error=google_failed`);
  }
}));

router.post('/kyc', requireAuth, upload.single('document'), asyncHandler(async (req, res) => {
  if (!req.file) throw httpError(400, 'A KYC document image is required.');
  const document = await uploadImage(req.file.buffer, { folder: 'kyc', privateFile: true });
  req.user.kyc = { status: 'pending', documentUrl: document.url, documentPublicId: document.publicId, submittedAt: new Date() };
  await req.user.save();
  res.status(201).json({ message: 'Your identity document was submitted privately for review.', status: req.user.kyc.status });
}));

router.get('/kyc', requireAuth, asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id);
  res.json({ status: user.kyc.status, submittedAt: user.kyc.submittedAt, reviewedAt: user.kyc.reviewedAt, reviewerNote: user.kyc.reviewerNote });
}));

export default router;
