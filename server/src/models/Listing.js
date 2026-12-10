import mongoose from 'mongoose';

const listingSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 120 },
  description: { type: String, required: true, maxlength: 5000 },
  category: { type: String, enum: ['electronics', 'tools', 'outdoor', 'home', 'events', 'vehicles', 'other'], required: true, index: true },
  pricePerDay: { type: Number, required: true, min: 1 },
  deposit: { type: Number, required: true, min: 0 },
  allowBuy: { type: Boolean, default: false },
  buyPrice: { type: Number, min: 1 },
  bookingMode: { type: String, enum: ['approval', 'instant'], default: 'approval' },
  location: {
    city: { type: String, required: true, trim: true, index: true },
    address: { type: String, required: true, trim: true },
    coordinates: { type: [Number], default: undefined }
  },
  images: [{ url: String, publicId: String }],
  status: { type: String, enum: ['pending', 'approved', 'rejected', 'paused'], default: 'pending', index: true },
  bookingLockToken: { type: String, select: false },
  bookingLockExpiresAt: { type: Date, select: false },
  reviewNote: String,
  reviewedAt: Date,
  averageRating: { type: Number, default: 0 },
  reviewCount: { type: Number, default: 0 }
}, { timestamps: true });

listingSchema.index({ 'location.coordinates': '2dsphere' }, { sparse: true });
listingSchema.index({ title: 'text', description: 'text', 'location.city': 'text' });
export const Listing = mongoose.model('Listing', listingSchema);
