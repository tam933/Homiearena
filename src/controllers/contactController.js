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

  return res.status(201).json({
    success: true,
    message: 'Thanks for reaching out! Our team will reply within 24 hours.',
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
