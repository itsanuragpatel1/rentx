import mongoose from 'mongoose';

const supportTicketSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  subject: { type: String, required: true, maxlength: 160 },
  message: { type: String, required: true, maxlength: 5000 },
  booking: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking' },
  status: { type: String, enum: ['open', 'in_progress', 'resolved'], default: 'open', index: true },
  response: { type: String, maxlength: 5000 },
  respondedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

export const SupportTicket = mongoose.model('SupportTicket', supportTicketSchema);
