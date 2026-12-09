import mongoose from 'mongoose';

const disputeSchema = new mongoose.Schema({
  booking: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', required: true, unique: true },
  openedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  reason: { type: String, required: true, maxlength: 3000 },
  evidenceUrls: [String],
  status: { type: String, enum: ['open', 'reviewing', 'resolved'], default: 'open', index: true },
  resolution: String,
  depositToOwner: Number,
  resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  resolvedAt: Date
}, { timestamps: true });

export const Dispute = mongoose.model('Dispute', disputeSchema);
