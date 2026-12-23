import { Router } from 'express';
import { body } from 'express-validator';
import * as authController from '../controllers/authController.js';
import * as otpController from '../controllers/otpController.js';
import { requireAuth } from '../middleware/auth.js';
import { authLimiter, otpSendLimiter, otpVerifyLimiter } from '../middleware/rateLimit.js';
import { validateRequest } from '../middleware/validate.js';

const router = Router();

router.post(
  '/register',
  authLimiter,
  [
    body('name').trim().isLength({ min: 2, max: 80 }).withMessage('Name must be between 2 and 80 characters.'),
    body('email').trim().isEmail().normalizeEmail({ gmail_remove_dots: false }).withMessage('Please enter a valid email address.'),
    body('phone').optional({ values: 'falsy' }).trim().isLength({ max: 30 }).withMessage('Phone number is too long.'),
    body('password')
      .isLength({ min: 6, max: 128 })
      .withMessage('Password must be at least 6 characters long.'),
  ],
  validateRequest,
  authController.register
);

router.post(
  '/login',
  authLimiter,
  [
    body('email').trim().isEmail().normalizeEmail({ gmail_remove_dots: false }).withMessage('Please enter a valid email address.'),
    body('password').notEmpty().withMessage('Password is required.'),
  ],
  validateRequest,
  authController.login
);

router.post('/logout', authController.logout);
router.get('/me', requireAuth, authController.me);
router.patch(
  '/me',
  requireAuth,
  [
    body('name').optional().trim().isLength({ min: 2, max: 80 }).withMessage('Name must be between 2 and 80 characters.'),
    body('phone').optional().trim().isLength({ max: 30 }).withMessage('Phone number is too long.'),
  ],
  validateRequest,
  authController.updateMe
);

// Email OTP Authentication Routes (Member Login, Admin Login & Signup Verification)
router.get('/otp/status', otpController.otpStatus);

router.post(
  '/otp/send',
  otpSendLimiter,
  [
    body('email').trim().isEmail().normalizeEmail({ gmail_remove_dots: false }).withMessage('Please enter a valid email address.'),
    body('purpose')
      .optional()
      .isIn(['login', 'admin', 'signup'])
      .withMessage('Invalid OTP purpose.'),
  ],
  validateRequest,
  otpController.sendOtp
);

router.post(
  '/otp/verify',
  otpVerifyLimiter,
  [
    body('email').trim().isEmail().normalizeEmail({ gmail_remove_dots: false }).withMessage('Please enter a valid email address.'),
    body('otp')
      .trim()
      .matches(/^\d{6}$/)
      .withMessage('Please enter a valid 6-digit verification code.'),
    body('purpose')
      .optional()
      .isIn(['login', 'admin', 'signup'])
      .withMessage('Invalid OTP purpose.'),
  ],
  validateRequest,
  otpController.verifyOtp
);

export default router;
