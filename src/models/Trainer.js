import mongoose from 'mongoose';

const trainerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    role: { type: String, required: true, trim: true },
    specialty: { type: String, required: true, trim: true },
    experience: { type: String, default: '5+ Years' },
    rating: { type: Number, default: 4.9, min: 1, max: 5 },
    clientsCount: { type: Number, default: 120 },
    bio: { type: String, required: true },
    certifications: [{ type: String }],
    schedule: { type: String, default: 'Mon – Sat, 6 AM – 8 PM' },
    instagram: { type: String, default: '' },
    image: { type: String, required: true },
  },
  { timestamps: true }
);

export const TrainerModel = mongoose.models.Trainer || mongoose.model('Trainer', trainerSchema);
