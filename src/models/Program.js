import mongoose from 'mongoose';

const programSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, trim: true },
    category: { type: String, required: true, trim: true },
    intensity: { type: String, enum: ['Beginner', 'Intermediate', 'Advanced', 'All Levels'], default: 'All Levels' },
    duration: { type: String, required: true },
    schedule: { type: String, default: 'Mon / Wed / Fri' },
    coach: { type: String, default: 'HomieArena Team' },
    calories: { type: String, default: '450-650 kcal' },
    description: { type: String, required: true },
    highlights: [{ type: String }],
    image: { type: String, required: true },
    featured: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const ProgramModel = mongoose.models.Program || mongoose.model('Program', programSchema);
