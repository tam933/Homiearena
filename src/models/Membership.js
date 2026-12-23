import mongoose from 'mongoose';

const membershipSchema = new mongoose.Schema(
  {
    memberCode: { type: String, required: true, unique: true },
    userId: { type: String, default: null },
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, required: true, trim: true },
    planId: { type: String, required: true },
    planName: { type: String, required: true },
    billingCycle: { type: String, enum: ['monthly', 'quarterly', 'annual'], default: 'monthly' },
    basePrice: { type: Number, required: true },
    discount: { type: Number, default: 0 },
    totalPrice: { type: Number, required: true },
    promoCode: { type: String, default: '' },
    preferredTrainer: { type: String, default: 'Any Available Coach' },
    fitnessGoal: { type: String, default: 'General Fitness' },
    startDate: { type: String, required: true },
    emergencyContact: { type: String, default: '' },
    medicalNotes: { type: String, default: '' },
    paymentMethod: { type: String, enum: ['card', 'upi', 'pay_at_desk'], default: 'card' },
    paymentStatus: { type: String, enum: ['paid', 'pending', 'refunded'], default: 'paid' },
    status: { type: String, enum: ['Active', 'Pending', 'Paused', 'Cancelled'], default: 'Active' },
  },
  { timestamps: true }
);

export const MembershipModel =
  mongoose.models.Membership || mongoose.model('Membership', membershipSchema);
