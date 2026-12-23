import bcrypt from 'bcryptjs';
import {
  clearAuthCookie,
  sanitizeUser,
  setAuthCookie,
  signToken,
} from '../middleware/auth.js';
import { store } from '../data/store.js';

export async function register(req, res) {
  const name = String(req.body.name || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const phone = String(req.body.phone || '').trim();
  const password = String(req.body.password || '');

  const existing = await store.users.findOne({ email });
  if (existing) {
    return res.status(409).json({
      success: false,
      message: 'An account with this email already exists.',
    });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  // Role is hardcoded to 'member' to prevent privilege escalation via signup payload
  const user = await store.users.create({
    name,
    email,
    phone,
    passwordHash,
    role: 'member',
  });

  const token = signToken(user);
  setAuthCookie(res, token);

  return res.status(201).json({
    success: true,
    message: 'Account created successfully. Welcome to HomieArena!',
    token,
    user: sanitizeUser(user),
  });
}

export async function login(req, res) {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');

  const user = await store.users.findOne({ email });
  if (!user) {
    return res.status(401).json({
      success: false,
      message: 'Invalid email or password.',
    });
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    return res.status(401).json({
      success: false,
      message: 'Invalid email or password.',
    });
  }

  const token = signToken(user);
  setAuthCookie(res, token);

  return res.json({
    success: true,
    message: `Welcome back, ${user.name}!`,
    token,
    user: sanitizeUser(user),
  });
}

export async function logout(_req, res) {
  clearAuthCookie(res);
  return res.json({ success: true, message: 'Signed out successfully.' });
}

export async function me(req, res) {
  return res.json({ success: true, user: req.user });
}

export async function updateMe(req, res) {
  const name = req.body.name !== undefined ? String(req.body.name).trim() : req.user.name;
  const phone = req.body.phone !== undefined ? String(req.body.phone).trim() : req.user.phone;

  if (name.length < 2 || name.length > 80) {
    return res.status(400).json({ success: false, message: 'Name must be between 2 and 80 characters.' });
  }
  if (phone.length > 30) {
    return res.status(400).json({ success: false, message: 'Phone number is too long.' });
  }

  const updated = await store.users.updateById(req.user.id, { name, phone });
  if (!updated) {
    return res.status(404).json({ success: false, message: 'Account not found.' });
  }

  return res.json({
    success: true,
    message: 'Profile updated successfully.',
    user: sanitizeUser(updated),
  });
}
