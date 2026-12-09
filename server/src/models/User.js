import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
  passwordHash: { type: String, select: false },
  googleId: { type: String, sparse: true, unique: true },
  roles: { type: [String], enum: ['renter', 'owner', 'admin'], default: ['renter', 'owner'] },
  adminSlot: { type: String, select: false },
  emailVerifiedAt: Date,
  otpHash: { type: String, select: false },
  otpExpiresAt: { type: Date, select: false },
  kyc: {
    status: { type: String, enum: ['not_submitted', 'pending', 'approved', 'rejected'], default: 'not_submitted' },
    documentUrl: { type: String, select: false },
    documentPublicId: { type: String, select: false },
    submittedAt: Date,
    reviewedAt: Date,
    reviewerNote: { type: String, maxlength: 500 }
  },
  avatarUrl: String,
  disabledAt: Date
}, { timestamps: true });

userSchema.index({ adminSlot: 1 }, { unique: true, sparse: true });
userSchema.set('toJSON', {
  transform(_doc, ret) {
    delete ret.passwordHash;
    delete ret.otpHash;
    delete ret.otpExpiresAt;
    delete ret.kyc;
    return ret;
  }
});

export const User = mongoose.model('User', userSchema);
