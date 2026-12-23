import { getEmailStatus, sendTestEmail } from '../config/email.js';
import { sanitizeUser } from '../middleware/auth.js';
import { store } from '../data/store.js';

export async function getOverview(_req, res) {
  const [users, programs, plans, trainers, gallery, memberships, contacts] = await Promise.all([
    store.users.list(),
    store.programs.list(),
    store.plans.list(),
    store.trainers.list(),
    store.gallery.list(),
    store.memberships.list(),
    store.contacts.list(),
  ]);

  const activeMemberships = memberships.filter((m) => m.status === 'Active');
  const pendingMemberships = memberships.filter((m) => m.status === 'Pending');
  const totalRevenue = memberships
    .filter((m) => m.paymentStatus === 'paid')
    .reduce((sum, m) => sum + Number(m.totalPrice || 0), 0);

  const openInquiries = contacts.filter((c) => c.status === 'New').length;

  // Plan distribution for chart
  const planMap = {};
  for (const plan of plans) {
    planMap[plan.name] = 0;
  }
  for (const m of memberships) {
    planMap[m.planName] = (planMap[m.planName] || 0) + 1;
  }
  const planBreakdown = Object.entries(planMap).map(([name, count]) => ({ name, members: count }));

  // 100% real 6-month aggregation computed directly from MongoDB/store membership records
  const now = new Date();
  const months = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleString('en-US', { month: 'short' });
    months.push({ key, month: label, revenue: 0, members: 0 });
  }
  const monthIndex = Object.fromEntries(months.map((m, idx) => [m.key, idx]));

  for (const m of memberships) {
    const rawDate = m.startDate || m.createdAt;
    if (!rawDate) continue;
    const d = new Date(rawDate);
    if (Number.isNaN(d.getTime())) continue;
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const idx = monthIndex[key];
    if (idx !== undefined) {
      months[idx].members += 1;
      if (m.paymentStatus === 'paid') {
        months[idx].revenue = Number((months[idx].revenue + Number(m.totalPrice || 0)).toFixed(2));
      }
    }
  }
  const revenueSeries = months.map(({ month, revenue, members }) => ({ month, revenue, members }));

  return res.json({
    success: true,
    data: {
      stats: {
        totalUsers: users.length,
        totalMemberships: memberships.length,
        activeMemberships: activeMemberships.length,
        pendingMemberships: pendingMemberships.length,
        totalRevenue: Number(totalRevenue.toFixed(2)),
        openInquiries,
        totalPrograms: programs.length,
        totalPlans: plans.length,
        totalTrainers: trainers.length,
        totalGalleryItems: gallery.length,
      },
      revenueSeries,
      planBreakdown,
      recentMemberships: memberships.slice(0, 5),
      recentContacts: contacts.slice(0, 5),
    },
  });
}

export async function listUsers(_req, res) {
  const users = await store.users.list();
  return res.json({ success: true, data: users.map(sanitizeUser) });
}

export async function updateUserRole(req, res) {
  const { role } = req.body;
  if (!['member', 'admin'].includes(role)) {
    return res.status(400).json({ success: false, message: 'Role must be member or admin.' });
  }
  if (String(req.params.id) === String(req.user.id) && role !== 'admin') {
    return res.status(400).json({ success: false, message: 'You cannot revoke your own admin access.' });
  }
  const updated = await store.users.updateById(req.params.id, { role });
  if (!updated) {
    return res.status(404).json({ success: false, message: 'User not found.' });
  }
  return res.json({ success: true, message: 'User role updated.', data: sanitizeUser(updated) });
}

export async function deleteUser(req, res) {
  if (String(req.params.id) === String(req.user.id)) {
    return res.status(400).json({ success: false, message: 'You cannot delete your own account.' });
  }
  const removed = await store.users.deleteById(req.params.id);
  if (!removed) {
    return res.status(404).json({ success: false, message: 'User not found.' });
  }
  return res.json({ success: true, message: 'User deleted.' });
}

export async function getAdminEmailStatus(_req, res) {
  return res.json({ success: true, data: getEmailStatus() });
}

export async function testAdminEmail(req, res) {
  const target = String(req.body?.email || req.user.email).trim().toLowerCase();
  const result = await sendTestEmail(target);
  return res.json({
    success: true,
    message: `Test email sent to ${result.to}! Check your inbox (and spam folder on first send).`,
    data: result,
  });
}
