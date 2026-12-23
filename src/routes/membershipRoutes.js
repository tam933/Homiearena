import { Router } from 'express';
import { body } from 'express-validator';
import * as membershipController from '../controllers/membershipController.js';
import { optionalAuth, requireAuth, requireRole } from '../middleware/auth.js';
import { formLimiter } from '../middleware/rateLimit.js';
import { validateRequest } from '../middleware/validate.js';

const router = Router();

router.post(
  '/promo',
  formLimiter,
  [body('code').trim().notEmpty().withMessage('Enter a promo code.')],
  validateRequest,
  membershipController.validatePromo
);

router.post(
  '/register',
  formLimiter,
  optionalAuth,
  [
    body('fullName').trim().isLength({ min: 2, max: 100 }).withMessage('Full name is required.'),
    body('email').trim().isEmail().normalizeEmail({ gmail_remove_dots: false }).withMessage('Valid email is required.'),
    body('phone').trim().isLength({ min: 6, max: 30 }).withMessage('Valid phone number is required.'),
    body('planId').trim().notEmpty().withMessage('Please select a membership plan.'),
    body('billingCycle')
      .optional()
      .isIn(['monthly', 'quarterly', 'annual'])
      .withMessage('Invalid billing cycle.'),
    body('paymentMethod')
      .optional()
      .isIn(['card', 'upi', 'pay_at_desk'])
      .withMessage('Invalid payment method.'),
  ],
  validateRequest,
  membershipController.registerMembership
);

router.get('/mine', requireAuth, membershipController.listMyMemberships);
router.patch('/mine/:id', requireAuth, membershipController.updateMyMembership);
router.get('/', requireAuth, requireRole('admin'), membershipController.listAllMemberships);
router.patch('/:id', requireAuth, requireRole('admin'), membershipController.updateMembershipStatus);
router.delete('/:id', requireAuth, requireRole('admin'), membershipController.deleteMembership);

export default router;
