import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');

dotenv.config({ path: path.join(ROOT_DIR, '.env') });

const isProd = process.env.NODE_ENV === 'production';
const isVercel = Boolean(process.env.VERCEL);

// In development, persist a generated secret locally so restarts keep sessions valid
// without ever committing a hardcoded static secret to source code.
function resolveJwtSecret() {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length >= 16) {
    return process.env.JWT_SECRET.trim();
  }
  if (isProd) {
    throw new Error('JWT_SECRET must be set (min 16 chars) in production.');
  }
  const secretPath = path.join(ROOT_DIR, 'src', 'data', '.dev-jwt-secret');
  fs.mkdirSync(path.dirname(secretPath), { recursive: true });
  if (fs.existsSync(secretPath)) {
    const existing = fs.readFileSync(secretPath, 'utf8').trim();
    if (existing.length >= 32) return existing;
  }
  const generated = crypto.randomBytes(48).toString('hex');
  fs.writeFileSync(secretPath, generated, { mode: 0o600 });
  return generated;
}

const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

// Include common local Vite dev origins during development
if (!isProd) {
  for (const origin of ['http://localhost:5173', 'http://localhost:5174', 'http://127.0.0.1:5173']) {
    if (!allowedOrigins.includes(origin)) allowedOrigins.push(origin);
  }
}

const smtpUser = (process.env.SMTP_USER || '').trim();
const smtpHost = (
  process.env.SMTP_HOST ||
  (smtpUser.toLowerCase().endsWith('@gmail.com') ? 'smtp.gmail.com' : '')
).trim();

export const env = {
  isProd,
  isVercel,
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  jwtSecret: resolveJwtSecret(),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  mongoUri: process.env.MONGO_URI || '',
  allowedOrigins,
  rootDir: ROOT_DIR,
  uploadsDir: isVercel ? path.join('/tmp', 'homiearena-uploads') : path.join(ROOT_DIR, 'uploads'),
  dataDir: isVercel ? path.join('/tmp', 'homiearena-data') : path.join(ROOT_DIR, 'src', 'data'),
  razorpayKeyId: process.env.RAZORPAY_KEY_ID || '',
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || '',
  contactNotifyEmail: (
    process.env.CONTACT_NOTIFY_EMAIL ||
    process.env.SMTP_FROM ||
    smtpUser ||
    'aryansinger435@gmail.com'
  ).trim(),
  smtp: {
    host: smtpHost,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: String(process.env.SMTP_SECURE || '').toLowerCase() === 'true' || Number(process.env.SMTP_PORT) === 465,
    user: smtpUser,
    pass: (process.env.SMTP_PASS || '').replace(/\s+/g, ''),
    from: (process.env.SMTP_FROM || smtpUser).trim(),
    fromName: (process.env.SMTP_FROM_NAME || 'HomieArena Security').trim(),
    replyTo: (process.env.SMTP_REPLY_TO || process.env.SMTP_FROM || smtpUser).trim(),
  },
};
