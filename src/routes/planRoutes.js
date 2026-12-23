import { Router } from 'express';
import { body } from 'express-validator';
import { planController } from '../controllers/contentController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';

const router = Router();

router.get('/', planController.list);
router.get('/:id', planController.getById);

router.post(
  '/',
  requireAuth,
  requireRole('admin'),
  [
    body('name').trim().isLength({ min: 2, max: 80 }).withMessage('Plan name is required.'),
    body('monthlyPrice').isFloat({ min: 0 }).withMessage('Valid monthly price is required.'),
    body('quarterlyPrice').isFloat({ min: 0 }).withMessage('Valid quarterly price is required.'),
    body('annualPrice').isFloat({ min: 0 }).withMessage('Valid annual price is required.'),
  ],
  validateRequest,
  planController.create
);

router.put(
  '/:id',
  requireAuth,
  requireRole('admin'),
  [
    body('name').optional().trim().isLength({ min: 2, max: 80 }).withMessage('Plan name must be at least 2 characters.'),
    body('monthlyPrice').optional().isFloat({ min: 0 }).withMessage('Valid monthly price is required.'),
    body('quarterlyPrice').optional().isFloat({ min: 0 }).withMessage('Valid quarterly price is required.'),
    body('annualPrice').optional().isFloat({ min: 0 }).withMessage('Valid annual price is required.'),
  ],
  validateRequest,
  planController.update
);
router.delete('/:id', requireAuth, requireRole('admin'), planController.remove);

export default router;
