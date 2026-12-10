import { Router } from 'express';
import { z } from 'zod';
import { Listing } from '../models/Listing.js';
import { Review } from '../models/Review.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { httpError } from '../middleware/errors.js';
import { notifyUser } from '../services/notifications.js';

const router = Router();
const isCloudinaryUrl = (value) => {
  try { return new URL(value).hostname === 'res.cloudinary.com'; } catch { return false; }
};
const listingBaseSchema = z.object({
  title: z.string().trim().min(5).max(120),
  description: z.string().trim().min(20).max(5000),
  category: z.enum(['electronics', 'tools', 'outdoor', 'home', 'events', 'vehicles', 'other']),
  pricePerDay: z.number().positive().max(1000000),
  deposit: z.number().min(0).max(10000000),
  allowBuy: z.boolean().optional(),
  buyPrice: z.number().positive().max(10000000).optional(),
  bookingMode: z.enum(['approval', 'instant']).optional(),
  city: z.string().trim().min(2).max(100),
  address: z.string().trim().min(3).max(250),
  images: z.array(z.object({
    url: z.string().url().refine(isCloudinaryUrl, 'Images must be uploaded to configured Cloudinary storage.'),
    publicId: z.string().optional()
  })).max(10).optional()
});
const listingInput = listingBaseSchema.extend({
  allowBuy: z.boolean().optional().default(false),
  bookingMode: z.enum(['approval', 'instant']).optional().default('approval'),
  images: listingBaseSchema.shape.images.default([])
});
const listingPatchInput = listingBaseSchema.partial();

router.get('/', asyncHandler(async (req, res) => {
  const query = z.object({
    search: z.string().trim().max(100).optional(),
    city: z.string().trim().max(100).optional(),
    category: z.enum(['electronics', 'tools', 'outdoor', 'home', 'events', 'vehicles', 'other']).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(48).default(12)
  }).parse(req.query);
  const filter = { status: 'approved' };
  if (query.category) filter.category = query.category;
  if (query.city) filter['location.city'] = new RegExp(query.city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  if (query.search) filter.$text = { $search: query.search };
  const [items, total] = await Promise.all([
    Listing.find(filter).populate('owner', 'name avatarUrl').sort({ createdAt: -1 }).skip((query.page - 1) * query.limit).limit(query.limit),
    Listing.countDocuments(filter)
  ]);
  res.json({ items, page: query.page, pages: Math.ceil(total / query.limit), total });
}));

router.get('/mine', requireAuth, asyncHandler(async (req, res) => {
  const items = await Listing.find({ owner: req.user.id }).sort({ createdAt: -1 });
  res.json({ items });
}));

router.post('/', requireAuth, asyncHandler(async (req, res) => {
  if (req.user.kyc.status !== 'approved') throw httpError(403, 'Complete identity verification before publishing a listing.');
  const data = listingInput.parse(req.body);
  if (data.allowBuy && !data.buyPrice) throw httpError(400, 'Enter a final Buy Now price when selling is enabled.');
  const listing = await Listing.create({
    owner: req.user.id,
    title: data.title,
    description: data.description,
    category: data.category,
    pricePerDay: data.pricePerDay,
    deposit: data.deposit,
    allowBuy: data.allowBuy,
    buyPrice: data.allowBuy ? data.buyPrice : undefined,
    bookingMode: data.bookingMode,
    location: { city: data.city, address: data.address },
    images: data.images
  });
  res.status(201).json({ listing });
}));

router.get('/:id/reviews', asyncHandler(async (req, res) => {
  const listing = await Listing.findById(req.params.id);
  if (!listing || listing.status !== 'approved') throw httpError(404, 'Listing not found.');
  const reviews = await Review.find({ listing: listing.id }).populate('renter', 'name avatarUrl').sort({ createdAt: -1 }).limit(50);
  res.json({ reviews, averageRating: listing.averageRating, reviewCount: listing.reviewCount });
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const listing = await Listing.findById(req.params.id).populate('owner', 'name avatarUrl createdAt');
  if (!listing || listing.status !== 'approved') throw httpError(404, 'Listing not found.');
  res.json({ listing });
}));

router.patch('/:id', requireAuth, asyncHandler(async (req, res) => {
  const listing = await Listing.findOne({ _id: req.params.id, owner: req.user.id });
  if (!listing) throw httpError(404, 'Listing not found.');
  const data = listingPatchInput.parse(req.body);
  const changedFields = Object.keys(data).filter((key) => data[key] !== undefined);
  const onlyBookingSettingsChanged = changedFields.length > 0
    && changedFields.every((key) => ['bookingMode', 'allowBuy', 'buyPrice'].includes(key));

  if (listing.status === 'approved' && !onlyBookingSettingsChanged) {
    listing.status = 'pending';
  }
  if (data.title !== undefined) listing.title = data.title;
  if (data.description !== undefined) listing.description = data.description;
  if (data.category !== undefined) listing.category = data.category;
  if (data.pricePerDay !== undefined) listing.pricePerDay = data.pricePerDay;
  if (data.deposit !== undefined) listing.deposit = data.deposit;
  if (data.allowBuy !== undefined) listing.allowBuy = data.allowBuy;
  if (data.buyPrice !== undefined) listing.buyPrice = data.buyPrice;
  if (data.bookingMode !== undefined) listing.bookingMode = data.bookingMode;
  if (!listing.allowBuy) listing.buyPrice = undefined;
  else if (!listing.buyPrice) throw httpError(400, 'Enter a final Buy Now price when selling is enabled.');
  if (data.city !== undefined) listing.location.city = data.city;
  if (data.address !== undefined) listing.location.address = data.address;
  if (data.images !== undefined) listing.images = data.images;
  if (listing.status !== 'approved') listing.status = 'pending';
  await listing.save();
  if (listing.status === 'pending') {
    await notifyUser(listing.owner, { type: 'listing', title: 'Listing updated', message: `${listing.title} has been resubmitted for approval.`, href: '/dashboard' });
  }
  res.json({ listing });
}));

export default router;
