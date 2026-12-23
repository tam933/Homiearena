import mongoose from 'mongoose';

const contactMessageSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, default: '', trim: true },
    subject: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    status: { type: String, enum: ['New', 'Read', 'Replied'], default: 'New' },
  },
  { timestamps: true }
);

export const ContactMessageModel =
  mongoose.models.ContactMessage || mongoose.model('ContactMessage', contactMessageSchema);
