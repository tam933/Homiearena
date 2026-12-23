import { Router } from 'express';
import { body } from 'express-validator';
import * as contactController from '../controllers/contactController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { formLimiter } from '../middleware/rateLimit.js';
import { validateRequest } from '../middleware/validate.js';

const router = Router();

router.post(
  '/',
  formLimiter,
  [
    body('name').trim().isLength({ min: 2, max: 80 }).withMessage('Please enter your name.'),
    body('email').trim().isEmail().normalizeEmail({ gmail_remove_dots: false }).withMessage('Please enter a valid email address.'),
    body('phone').optional({ checkFalsy: true }).trim().isLength({ max: 30 }).withMessage('Phone number is too long.'),
    body('subject').trim().isLength({ min: 2, max: 140 }).withMessage('Please enter a subject.'),
    body('message').trim().isLength({ min: 10, max: 2000 }).withMessage('Message must be at least 10 characters.'),
  ],
  validateRequest,
  contactController.submitContact
);

router.get('/', requireAuth, requireRole('admin'), contactController.listContacts);
router.patch('/:id', requireAuth, requireRole('admin'), contactController.updateContactStatus);
router.delete('/:id', requireAuth, requireRole('admin'), contactController.deleteContact);

export default router;
