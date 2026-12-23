import { Router } from 'express';
import { body } from 'express-validator';
import { trainerController } from '../controllers/contentController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';

const router = Router();

router.get('/', trainerController.list);
router.get('/:id', trainerController.getById);

router.post(
  '/',
  requireAuth,
  requireRole('admin'),
  [
    body('name').trim().isLength({ min: 2, max: 80 }).withMessage('Trainer name is required.'),
    body('role').trim().notEmpty().withMessage('Trainer role is required.'),
    body('specialty').trim().notEmpty().withMessage('Specialty is required.'),
    body('bio').trim().isLength({ min: 10 }).withMessage('Bio must be at least 10 characters.'),
    body('image').trim().notEmpty().withMessage('Image URL is required.'),
  ],
  validateRequest,
  trainerController.create
);

router.put(
  '/:id',
  requireAuth,
  requireRole('admin'),
  [
    body('name').optional().trim().isLength({ min: 2, max: 80 }).withMessage('Trainer name must be at least 2 characters.'),
    body('role').optional().trim().notEmpty().withMessage('Trainer role cannot be empty.'),
    body('specialty').optional().trim().notEmpty().withMessage('Specialty cannot be empty.'),
    body('bio').optional().trim().isLength({ min: 10 }).withMessage('Bio must be at least 10 characters.'),
    body('image').optional().trim().notEmpty().withMessage('Image URL cannot be empty.'),
  ],
  validateRequest,
  trainerController.update
);
router.delete('/:id', requireAuth, requireRole('admin'), trainerController.remove);

export default router;
