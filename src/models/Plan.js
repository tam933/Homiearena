import mongoose from 'mongoose';

const planSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    tagline: { type: String, default: '' },
    monthlyPrice: { type: Number, required: true, min: 0 },
    quarterlyPrice: { type: Number, required: true, min: 0 },
    annualPrice: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'USD' },
    badge: { type: String, default: '' },
    featured: { type: Boolean, default: false },
    features: [{ type: String }],
    limits: {
      classesPerWeek: { type: String, default: 'Unlimited' },
      personalTraining: { type: String, default: 'None' },
      guestPasses: { type: String, default: '0' },
      recoveryAccess: { type: String, default: 'No' },
    },
  },
  { timestamps: true }
);

export const PlanModel = mongoose.models.Plan || mongoose.model('Plan', planSchema);
