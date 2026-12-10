import mongoose from 'mongoose';

const evidenceSchema = new mongoose.Schema({
  urls: [String],
  note: { type: String, maxlength: 1000 },
  submittedAt: Date
}, { _id: false });

const bookingSchema = new mongoose.Schema({
  listing: { type: mongoose.Schema.Types.ObjectId, ref: 'Listing', required: true, index: true },
  renter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  startAt: { type: Date, required: true },
  endAt: { type: Date, required: true },
  orderType: { type: String, enum: ['rent', 'buy'], default: 'rent', index: true },
  status: {
    type: String,
    enum: ['requested', 'approved', 'confirmed', 'active', 'return_requested', 'returned', 'completed', 'overdue', 'cancelled', 'disputed'],
    default: 'requested',
    index: true
  },
  payment: {
    status: { type: String, enum: ['unpaid', 'paid', 'refunded', 'settled'], default: 'unpaid' },
    amount: { type: Number, required: true },
    deliveryFee: { type: Number, default: 0 },
    depositAmount: { type: Number, required: true },
    method: { type: String, default: 'simulated' },
    paidAt: Date,
    reference: String
  },
  pickupOtpHash: { type: String, select: false },
  pickupOtpCode: { type: String, select: false },
  returnOtpHash: { type: String, select: false },
  returnOtpCode: { type: String, select: false },
  otpExpiresAt: { type: Date, select: false },
  pickupEvidence: { type: evidenceSchema, default: () => ({}) },
  returnEvidence: { type: evidenceSchema, default: () => ({}) },
  returnInspection: {
    outcome: { type: String, enum: ['no_issue', 'damage_reported'], default: 'no_issue' },
    note: { type: String, trim: true, maxlength: 1000 },
    checkedAt: Date
  },
  actualReturnedAt: Date,
  fulfillment: {
    mode: { type: String, enum: ['self_pickup', 'delivery'], default: 'self_pickup' },
    pickupAddress: { type: String, trim: true, maxlength: 300 },
    dropAddress: { type: String, trim: true, maxlength: 300 },
    trackingStatus: {
      type: String,
      enum: ['not_required', 'pending_dispatch', 'pickup_scheduled', 'out_for_delivery', 'delivered', 'return_pickup_scheduled', 'returned'],
      default: 'not_required'
    },
    trackingCode: { type: String, trim: true, maxlength: 80 },
    courierName: { type: String, trim: true, maxlength: 120 },
    trackingNote: { type: String, trim: true, maxlength: 500 },
    updatedAt: Date
  },
  recoveryCase: {
    openedAt: Date,
    status: { type: String, enum: ['open', 'resolved', 'closed'] },
    incidentReportUrl: String,
    resolution: String
  },
  depositSettlement: {
    amountToOwner: { type: Number, default: 0 },
    amountToRenter: { type: Number, default: 0 },
    note: String,
    settledAt: Date
  },
  disputeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Dispute' }
}, { timestamps: true });

bookingSchema.index({ listing: 1, startAt: 1, endAt: 1, status: 1 });
bookingSchema.set('toJSON', {
  transform(_doc, ret) {
    delete ret.pickupOtpHash;
    delete ret.pickupOtpCode;
    delete ret.returnOtpHash;
    delete ret.returnOtpCode;
    delete ret.otpExpiresAt;
    return ret;
  }
});
export const Booking = mongoose.model('Booking', bookingSchema);
