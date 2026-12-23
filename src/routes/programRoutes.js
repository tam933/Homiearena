import { Router } from 'express';
import { body } from 'express-validator';
import { programController } from '../controllers/contentController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';

const router = Router();

router.get('/', programController.list);
router.get('/:id', programController.getById);

router.post(
  '/',
  requireAuth,
  requireRole('admin'),
  [
    body('title').trim().isLength({ min: 2, max: 100 }).withMessage('Program title is required.'),
    body('category').trim().notEmpty().withMessage('Category is required.'),
    body('duration').trim().notEmpty().withMessage('Duration is required.'),
    body('description').trim().isLength({ min: 10 }).withMessage('Description must be at least 10 characters.'),
    body('image').trim().notEmpty().withMessage('Image URL is required.'),
  ],
  validateRequest,
  programController.create
);

router.put(
  '/:id',
  requireAuth,
  requireRole('admin'),
  [
    body('title').optional().trim().isLength({ min: 2, max: 100 }).withMessage('Program title must be at least 2 characters.'),
    body('category').optional().trim().notEmpty().withMessage('Category cannot be empty.'),
    body('duration').optional().trim().notEmpty().withMessage('Duration cannot be empty.'),
    body('description').optional().trim().isLength({ min: 10 }).withMessage('Description must be at least 10 characters.'),
    body('image').optional().trim().notEmpty().withMessage('Image URL cannot be empty.'),
  ],
  validateRequest,
  programController.update
);
router.delete('/:id', requireAuth, requireRole('admin'), programController.remove);

export default router;
