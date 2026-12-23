import { sendContactNotificationEmail } from '../config/email.js';
import { store } from '../data/store.js';

export async function submitContact(req, res) {
  const record = await store.contacts.create({
    name: String(req.body.name).trim(),
    email: String(req.body.email).trim().toLowerCase(),
    phone: String(req.body.phone || '').trim(),
    subject: String(req.body.subject).trim(),
    message: String(req.body.message).trim(),
    status: 'New',
  });

  let emailNotified = false;
  try {
    const result = await sendContactNotificationEmail(record);
    emailNotified = Boolean(result?.sent);
  } catch (err) {
    console.error('[CONTACT][EMAIL-ERROR]', err?.code || '', err?.message || err);
  }

  return res.status(201).json({
    success: true,
    message: emailNotified
      ? 'Thanks for reaching out! Your message has been emailed to our team.'
      : 'Thanks for reaching out! Your message has been saved for our team.',
    emailNotified,
    data: record,
  });
}

export async function listContacts(_req, res) {
  const items = await store.contacts.list();
  return res.json({ success: true, data: items });
}

export async function updateContactStatus(req, res) {
  const { status } = req.body;
  if (!['New', 'Read', 'Replied'].includes(status)) {
    return res.status(400).json({ success: false, message: 'Invalid message status.' });
  }
  const updated = await store.contacts.updateById(req.params.id, { status });
  if (!updated) {
    return res.status(404).json({ success: false, message: 'Message not found.' });
  }
  return res.json({ success: true, message: 'Message status updated.', data: updated });
}

export async function deleteContact(req, res) {
  const removed = await store.contacts.deleteById(req.params.id);
  if (!removed) {
    return res.status(404).json({ success: false, message: 'Message not found.' });
  }
  return res.json({ success: true, message: 'Message deleted.' });
}
