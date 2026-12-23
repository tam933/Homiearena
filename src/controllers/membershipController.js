import crypto from 'node:crypto';
import { store } from '../data/store.js';

const PROMO_CODES = {
  HOMIE10: 0.1,
  ARENA15: 0.15,
  FOUNDER20: 0.2,
};

function computePlanPrice(plan, cycle) {
  if (cycle === 'annual') return Number(plan.annualPrice) || Number(plan.monthlyPrice) * 12;
  if (cycle === 'quarterly') return Number(plan.quarterlyPrice) || Number(plan.monthlyPrice) * 3;
  return Number(plan.monthlyPrice) || 0;
}

export async function registerMembership(req, res) {
  const {
    fullName,
    email,
    phone,
    planId,
    billingCycle = 'monthly',
    promoCode = '',
    preferredTrainer = 'Any Available Coach',
    fitnessGoal = 'General Fitness',
    startDate,
    emergencyContact = '',
    medicalNotes = '',
    paymentMethod = 'card',
  } = req.body;

  // Always compute price strictly on the server from DB plan record
  const plan = await store.plans.findById(planId);
  if (!plan) {
    return res.status(404).json({
      success: false,
      message: 'Selected membership plan was not found.',
    });
  }

  const safeCycle = ['monthly', 'quarterly', 'annual'].includes(billingCycle) ? billingCycle : 'monthly';
  const safePaymentMethod = ['card', 'upi', 'pay_at_desk'].includes(paymentMethod) ? paymentMethod : 'card';

  const basePrice = computePlanPrice(plan, safeCycle);
  const normalizedCode = String(promoCode || '').trim().toUpperCase();
  const discountRate = PROMO_CODES[normalizedCode] || 0;
  const discount = Number((basePrice * discountRate).toFixed(2));
  const totalPrice = Number((basePrice - discount).toFixed(2));

  let memberCode = `HA-${new Date().getFullYear()}-${crypto.randomInt(100000, 999999)}`;
  // Ensure unique member code even under heavy load
  for (let attempt = 0; attempt < 5; attempt++) {
    const clash = await store.memberships.findOne({ memberCode });
    if (!clash) break;
    memberCode = `HA-${new Date().getFullYear()}-${crypto.randomInt(100000, 999999)}`;
  }

  const parsedStart = startDate && !Number.isNaN(Date.parse(startDate))
    ? String(startDate).slice(0, 10)
    : new Date().toISOString().slice(0, 10);

  const record = await store.memberships.create({
    memberCode,
    userId: req.user ? req.user.id : null,
    fullName: String(fullName).trim(),
    email: String(email).trim().toLowerCase(),
    phone: String(phone).trim(),
    planId: plan.id,
    planName: plan.name,
    billingCycle: safeCycle,
    basePrice,
    discount,
    totalPrice,
    promoCode: discountRate > 0 ? normalizedCode : '',
    preferredTrainer: String(preferredTrainer || 'Any Available Coach').trim(),
    fitnessGoal: String(fitnessGoal || 'General Fitness').trim(),
    startDate: parsedStart,
    emergencyContact: String(emergencyContact || '').trim(),
    medicalNotes: String(medicalNotes || '').trim(),
    paymentMethod: safePaymentMethod,
    paymentStatus: safePaymentMethod === 'pay_at_desk' ? 'pending' : 'paid',
    status: safePaymentMethod === 'pay_at_desk' ? 'Pending' : 'Active',
  });

  return res.status(201).json({
    success: true,
    message:
      safePaymentMethod === 'pay_at_desk'
        ? 'Membership reserved! Complete payment at the front desk to activate.'
        : 'Membership activated! Welcome to HomieArena.',
    data: record,
  });
}

export async function validatePromo(req, res) {
  const code = String(req.body.code || '').trim().toUpperCase();
  const rate = PROMO_CODES[code];
  if (!rate) {
    return res.status(404).json({ success: false, message: 'Invalid promo code.' });
  }
  return res.json({
    success: true,
    code,
    discountPercent: Math.round(rate * 100),
    message: `${Math.round(rate * 100)}% discount applied!`,
  });
}

export async function listMyMemberships(req, res) {
  const all = await store.memberships.list();
  const mine = all.filter(
    (m) =>
      (m.userId && String(m.userId) === String(req.user.id)) ||
      String(m.email).toLowerCase() === String(req.user.email).toLowerCase()
  );
  return res.json({ success: true, data: mine });
}

export async function updateMyMembership(req, res) {
  const { status } = req.body;
  if (!['Active', 'Paused', 'Cancelled'].includes(status)) {
    return res.status(400).json({ success: false, message: 'Members can only set status to Active, Paused, or Cancelled.' });
  }
  const existing = await store.memberships.findById(req.params.id);
  if (!existing) {
    return res.status(404).json({ success: false, message: 'Membership not found.' });
  }
  const isOwner =
    (existing.userId && String(existing.userId) === String(req.user.id)) ||
    String(existing.email).toLowerCase() === String(req.user.email).toLowerCase();
  if (!isOwner) {
    return res.status(403).json({ success: false, message: 'You can only manage your own membership.' });
  }
  if (existing.status === 'Pending' && status === 'Active') {
    return res.status(400).json({
      success: false,
      message: 'Pending memberships must be activated at the front desk after payment.',
    });
  }
  if (existing.status === 'Cancelled' && status !== 'Cancelled') {
    return res.status(400).json({
      success: false,
      message: 'Cancelled memberships cannot be reactivated online. Please register a new pass or contact support.',
    });
  }
  const updated = await store.memberships.updateById(req.params.id, { status });
  return res.json({
    success: true,
    message: `Membership updated to ${status}.`,
    data: updated,
  });
}

export async function listAllMemberships(_req, res) {
  const items = await store.memberships.list();
  return res.json({ success: true, data: items });
}

export async function updateMembershipStatus(req, res) {
  const { status, paymentStatus } = req.body;
  const patch = {};
  if (status && ['Active', 'Pending', 'Paused', 'Cancelled'].includes(status)) {
    patch.status = status;
  }
  if (paymentStatus && ['paid', 'pending', 'refunded'].includes(paymentStatus)) {
    patch.paymentStatus = paymentStatus;
  }
  if (Object.keys(patch).length === 0) {
    return res.status(400).json({ success: false, message: 'No valid status updates provided.' });
  }

  const updated = await store.memberships.updateById(req.params.id, patch);
  if (!updated) {
    return res.status(404).json({ success: false, message: 'Membership record not found.' });
  }
  return res.json({ success: true, message: 'Membership updated.', data: updated });
}

export async function deleteMembership(req, res) {
  const removed = await store.memberships.deleteById(req.params.id);
  if (!removed) {
    return res.status(404).json({ success: false, message: 'Membership record not found.' });
  }
  return res.json({ success: true, message: 'Membership deleted.' });
}
