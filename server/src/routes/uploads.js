import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { httpError } from '../middleware/errors.js';
import { uploadImage } from '../services/uploads.js';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024 }, fileFilter: (_req, file, done) => {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) return done(httpError(400, 'Upload a JPEG, PNG, or WebP image.'));
  done(null, true);
} });

router.post('/:kind', requireAuth, upload.single('image'), asyncHandler(async (req, res) => {
  const kind = z.enum(['listing', 'evidence']).parse(req.params.kind);
  if (!req.file) throw httpError(400, 'An image file is required.');
  const result = await uploadImage(req.file.buffer, { folder: kind, privateFile: kind === 'evidence' });
  res.status(201).json(result);
}));

export default router;
