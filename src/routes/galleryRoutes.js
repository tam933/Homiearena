import { Router } from 'express';
import { body } from 'express-validator';
import { galleryController } from '../controllers/contentController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { uploadImage } from '../middleware/upload.js';
import { validateRequest } from '../middleware/validate.js';

const router = Router();

router.get('/', galleryController.list);

router.post(
  '/',
  requireAuth,
  requireRole('admin'),
  uploadImage.single('imageFile'),
  [
    body('title').trim().isLength({ min: 2, max: 100 }).withMessage('Title is required.'),
    body('category').trim().notEmpty().withMessage('Category is required.'),
  ],
  validateRequest,
  galleryController.createWithUpload
);

router.put(
  '/:id',
  requireAuth,
  requireRole('admin'),
  uploadImage.single('imageFile'),
  [
    body('title').optional().trim().isLength({ min: 2, max: 100 }).withMessage('Title must be at least 2 characters.'),
    body('category').optional().trim().notEmpty().withMessage('Category cannot be empty.'),
  ],
  validateRequest,
  galleryController.updateWithUpload
);

router.delete('/:id', requireAuth, requireRole('admin'), galleryController.remove);

export default router;
