import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { getEmailStatus, sendOtpEmail } from '../config/email.js';
import { sanitizeUser, setAuthCookie, signToken } from '../middleware/auth.js';
import { store } from '../data/store.js';

const OTP_EXPIRES_MINUTES = 5;
const RESEND_COOLDOWN_SECONDS = 60;
const MAX_VERIFY_ATTEMPTS = 5;

function generateSixDigitCode() {
  return String(crypto.randomInt(100000, 1000000));
}

export async function otpStatus(_req, res) {
  return res.json({
    success: true,
    emailService: getEmailStatus(),
    expiresMinutes: OTP_EXPIRES_MINUTES,
    resendCooldownSeconds: RESEND_COOLDOWN_SECONDS,
  });
}

export async function sendOtp(req, res) {
  const email = String(req.body.email || '').trim().toLowerCase();
  const purpose = ['login', 'admin', 'signup'].includes(req.body.purpose) ? req.body.purpose : 'login';

  // Validate account eligibility before sending OTP
  const existingUser = await store.users.findOne({ email });

  if (purpose === 'login' && !existingUser) {
    return res.status(404).json({
      success: false,
      message: 'No account found with this email. Please create an account first.',
    });
  }

  if (purpose === 'admin') {
    if (!existingUser || existingUser.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'This email does not have administrator access.',
      });
    }
  }

  if (purpose === 'signup' && existingUser) {
    return res.status(409).json({
      success: false,
      message: 'An account with this email already exists. Please sign in instead.',
    });
  }

  // Enforce resend cooldown
  const existingOtps = await store.otps.list({ email, purpose });
  const latest = existingOtps.find((o) => !o.consumedAt);
  if (latest && latest.createdAt) {
    const elapsedSec = (Date.now() - new Date(latest.createdAt).getTime()) / 1000;
    if (elapsedSec < RESEND_COOLDOWN_SECONDS) {
      const waitSec = Math.ceil(RESEND_COOLDOWN_SECONDS - elapsedSec);
      return res.status(429).json({
        success: false,
        message: `Please wait ${waitSec}s before requesting a new code.`,
        retryAfterSeconds: waitSec,
      });
    }
  }

  // Invalidate any previous unused OTPs for this email+purpose
  for (const old of existingOtps) {
    if (!old.consumedAt) {
      await store.otps.updateById(old.id, { consumedAt: new Date().toISOString() });
    }
  }

  const code = generateSixDigitCode();
  const codeHash = await bcrypt.hash(code, 10);
  const expiresAt = new Date(Date.now() + OTP_EXPIRES_MINUTES * 60 * 1000);

  const createdOtp = await store.otps.create({
    email,
    purpose,
    codeHash,
    attempts: 0,
    maxAttempts: MAX_VERIFY_ATTEMPTS,
    expiresAt: expiresAt.toISOString(),
    consumedAt: null,
  });

  let delivery;
  try {
    delivery = await sendOtpEmail({
      to: email,
      code,
      recipientName: existingUser?.name || req.body.name || '',
      purpose,
      expiresMinutes: OTP_EXPIRES_MINUTES,
    });
  } catch (err) {
    // Clean up failed OTP record so user can immediately retry without cooldown lockout
    await store.otps.deleteById(createdOtp.id).catch(() => {});
    console.error('[OTP] Email send failed:', err.message);
    return res.status(502).json({
      success: false,
      message: `Failed to send email via SMTP (${err.message}). Check SMTP settings in backend/.env.`,
    });
  }

  return res.json({
    success: true,
    message: delivery.sent
      ? `A 6-digit verification code has been sent to ${email}. Check your inbox.`
      : `SMTP is not configured yet in backend/.env — using development preview OTP.`,
    deliveryMode: delivery.deliveryMode,
    expiresInSeconds: OTP_EXPIRES_MINUTES * 60,
    resendAfterSeconds: RESEND_COOLDOWN_SECONDS,
    // Only included when SMTP isn't configured in non-production dev mode
    ...(delivery.previewCode ? { devPreviewOtp: delivery.previewCode } : {}),
  });
}

export async function verifyOtp(req, res) {
  const email = String(req.body.email || '').trim().toLowerCase();
  const otp = String(req.body.otp || '').trim();
  const purpose = ['login', 'admin', 'signup'].includes(req.body.purpose) ? req.body.purpose : 'login';

  const candidates = await store.otps.list({ email, purpose, consumedAt: null });
  const record = candidates.find((o) => !o.consumedAt);

  if (!record) {
    return res.status(400).json({
      success: false,
      message: 'No active verification code found. Please request a new code.',
    });
  }

  if (new Date(record.expiresAt).getTime() < Date.now()) {
    await store.otps.updateById(record.id, { consumedAt: new Date().toISOString() });
    return res.status(400).json({
      success: false,
      message: 'Verification code has expired. Please request a new code.',
    });
  }

  if (Number(record.attempts || 0) >= Number(record.maxAttempts || MAX_VERIFY_ATTEMPTS)) {
    await store.otps.updateById(record.id, { consumedAt: new Date().toISOString() });
    return res.status(429).json({
      success: false,
      message: 'Too many wrong attempts. Please request a new verification code.',
    });
  }

  const matched = await bcrypt.compare(otp, record.codeHash);
  if (!matched) {
    const nextAttempts = Number(record.attempts || 0) + 1;
    const remaining = Math.max(0, Number(record.maxAttempts || MAX_VERIFY_ATTEMPTS) - nextAttempts);
    await store.otps.updateById(record.id, {
      attempts: nextAttempts,
      ...(remaining === 0 ? { consumedAt: new Date().toISOString() } : {}),
    });
    return res.status(401).json({
      success: false,
      message:
        remaining > 0
          ? `Invalid code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
          : 'Maximum attempts reached. Please request a new code.',
    });
  }

  // Mark OTP consumed immediately (single-use)
  await store.otps.updateById(record.id, { consumedAt: new Date().toISOString() });

  let user = await store.users.findOne({ email });

  if (purpose === 'signup') {
    if (user) {
      return res.status(409).json({ success: false, message: 'Account already exists.' });
    }
    const name = String(req.body.name || '').trim();
    const phone = String(req.body.phone || '').trim();
    const password = String(req.body.password || '');
    if (name.length < 2 || password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Name (min 2 chars) and password (min 6 chars) are required to complete signup.',
      });
    }
    const passwordHash = await bcrypt.hash(password, 10);
    user = await store.users.create({
      name,
      email,
      phone,
      passwordHash,
      role: 'member', // Always member on signup
    });
  } else {
    if (!user) {
      return res.status(404).json({ success: false, message: 'Account not found.' });
    }
    if (purpose === 'admin' && user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Admin privileges required.' });
    }
  }

  const token = signToken(user);
  setAuthCookie(res, token);

  return res.json({
    success: true,
    message:
      purpose === 'admin'
        ? `Admin access verified. Welcome back, ${user.name}!`
        : purpose === 'signup'
        ? 'Email verified! Your HomieArena account is active.'
        : `Signed in as ${user.name}.`,
    token,
    user: sanitizeUser(user),
  });
}
