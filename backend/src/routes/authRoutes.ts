import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { validateBody } from '../middleware/validate';
import { authLimiter, otpLimiter } from '../middleware/rateLimiters';
import { authenticate, AuthenticatedRequest } from '../middleware/auth';
import { Retailer } from '../models/Retailer';
import { Admin } from '../models/Admin';
import { Address } from '../models/Address';
import { CreditAccount } from '../models/CreditAccount';
import { sendOtpToMobile, verifyOtpForMobile } from '../services/otpService';
import {
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../utils/jwt';
import { AppError } from '../utils/errors';
import { logAudit } from '../utils/audit';

const router = Router();

const mobileSchema = z.string().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number');

const requestOtpSchema = z.object({
  mobile: mobileSchema,
});

const verifyOtpSchema = z.object({
  mobile: mobileSchema,
  otp: z.string().regex(/^\d{6}$/, 'OTP must be a 6-digit code'),
});

const registerRetailerSchema = z.object({
  mobile: mobileSchema,
  otp: z.string().regex(/^\d{6}$/, 'Valid 6-digit OTP is required for registration').optional(),
  ownerName: z.string().trim().min(2).max(100),
  shopName: z.string().trim().min(2).max(150),
  email: z.string().trim().email().optional().or(z.literal('')),
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, 'Invalid GSTIN format')
    .optional()
    .or(z.literal('')),
  businessType: z
    .enum(['PROPRIETORSHIP', 'PARTNERSHIP', 'PVT_LTD', 'LLP', 'OTHER'])
    .default('PROPRIETORSHIP'),
  yearsInBusiness: z.coerce.number().int().min(0).max(100).optional(),
  monthlyTurnoverEstimate: z.string().trim().max(80).optional(),
  businessNotes: z.string().trim().max(500).optional(),
  addressLine1: z.string().trim().min(3).max(200),
  addressLine2: z.string().trim().max(200).optional(),
  landmark: z.string().trim().max(120).optional(),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  pincode: z.string().regex(/^[1-9][0-9]{5}$/, 'Invalid 6-digit pincode'),
});

const adminLoginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(6),
});

const refreshTokenSchema = z.object({
  refreshToken: z.string().min(10),
});

async function issueRetailerTokens(retailerId: string) {
  const accessToken = signAccessToken({ sub: retailerId, role: 'RETAILER' });
  const { token: refreshToken } = signRefreshToken({ sub: retailerId, role: 'RETAILER' });
  await Retailer.findByIdAndUpdate(retailerId, {
    refreshTokenHash: hashToken(refreshToken),
    lastLoginAt: new Date(),
  });
  return { accessToken, refreshToken };
}

// 1. Request OTP (Retailer login / registration)
router.post(
  '/retailer/request-otp',
  otpLimiter,
  validateBody(requestOtpSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { mobile } = req.body;
      const existingRetailer = await Retailer.findOne({ mobile }).select('status shopName');
      const result = await sendOtpToMobile(mobile);

      res.json({
        success: true,
        data: {
          mobile,
          isRegistered: Boolean(existingRetailer),
          status: existingRetailer?.status ?? null,
          ...result,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

// 2. Verify OTP (Retailer login)
router.post(
  '/retailer/verify-otp',
  authLimiter,
  validateBody(verifyOtpSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { mobile, otp } = req.body;
      await verifyOtpForMobile(mobile, otp);

      const retailer = await Retailer.findOne({ mobile });
      if (!retailer) {
        res.json({
          success: true,
          data: {
            isRegistered: false,
            mobile,
            requiresRegistration: true,
          },
        });
        return;
      }

      const tokens = await issueRetailerTokens(retailer._id.toString());

      await logAudit({
        actorRole: 'RETAILER',
        actorId: retailer._id,
        action: 'RETAILER_LOGIN',
        targetModel: 'Retailer',
        targetId: retailer._id.toString(),
        ipAddress: req.ip,
      });

      res.json({
        success: true,
        data: {
          isRegistered: true,
          requiresRegistration: false,
          ...tokens,
          retailer,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

// 3. Register Retailer (after OTP verification or with OTP)
router.post(
  '/retailer/register',
  authLimiter,
  validateBody(registerRetailerSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = req.body;
      if (data.otp) {
        await verifyOtpForMobile(data.mobile, data.otp);
      }

      const existing = await Retailer.findOne({ mobile: data.mobile });
      if (existing) {
        throw new AppError(
          'A retailer account with this mobile number already exists',
          409,
          'RETAILER_EXISTS'
        );
      }

      const retailer = await Retailer.create({
        ownerName: data.ownerName,
        shopName: data.shopName,
        mobile: data.mobile,
        email: data.email || undefined,
        gstin: data.gstin || undefined,
        businessType: data.businessType,
        yearsInBusiness: data.yearsInBusiness,
        monthlyTurnoverEstimate: data.monthlyTurnoverEstimate,
        businessNotes: data.businessNotes,
        city: data.city,
        state: data.state,
        status: 'PENDING',
      });

      const defaultAddress = await Address.create({
        retailer: retailer._id,
        label: 'SHOP',
        recipientName: data.ownerName,
        phone: data.mobile,
        line1: data.addressLine1,
        line2: data.addressLine2,
        landmark: data.landmark,
        city: data.city,
        state: data.state,
        pincode: data.pincode,
        isDefault: true,
      });

      retailer.defaultAddress = defaultAddress._id;
      await retailer.save();

      await CreditAccount.create({
        retailer: retailer._id,
        isEnabled: false,
        status: 'ACTIVE',
        creditLimit: 0,
        usedCredit: 0,
        outstandingBalance: 0,
      });

      const tokens = await issueRetailerTokens(retailer._id.toString());

      await logAudit({
        actorRole: 'RETAILER',
        actorId: retailer._id,
        action: 'RETAILER_REGISTERED',
        targetModel: 'Retailer',
        targetId: retailer._id.toString(),
        metadata: { shopName: retailer.shopName, city: retailer.city },
        ipAddress: req.ip,
      });

      res.status(201).json({
        success: true,
        data: {
          ...tokens,
          retailer,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

// 4. Refresh tokens (Retailer & Admin)
router.post(
  '/refresh',
  validateBody(refreshTokenSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { refreshToken } = req.body;
      const payload = verifyRefreshToken(refreshToken);
      const tokenHash = hashToken(refreshToken);

      if (payload.role === 'RETAILER') {
        const retailer = await Retailer.findById(payload.sub).select('+refreshTokenHash');
        if (!retailer || retailer.refreshTokenHash !== tokenHash) {
          throw new AppError('Invalid or revoked refresh token', 401, 'INVALID_REFRESH_TOKEN');
        }
        const accessToken = signAccessToken({ sub: retailer._id.toString(), role: 'RETAILER' });
        const { token: newRefresh } = signRefreshToken({
          sub: retailer._id.toString(),
          role: 'RETAILER',
        });
        retailer.refreshTokenHash = hashToken(newRefresh);
        await retailer.save();

        res.json({
          success: true,
          data: { accessToken, refreshToken: newRefresh },
        });
        return;
      }

      if (payload.role === 'ADMIN') {
        const admin = await Admin.findById(payload.sub).select('+refreshTokenHash');
        if (!admin || !admin.isActive || admin.refreshTokenHash !== tokenHash) {
          throw new AppError('Invalid or revoked refresh token', 401, 'INVALID_REFRESH_TOKEN');
        }
        const accessToken = signAccessToken({
          sub: admin._id.toString(),
          role: 'ADMIN',
          adminRole: admin.role,
        });
        const { token: newRefresh } = signRefreshToken({
          sub: admin._id.toString(),
          role: 'ADMIN',
        });
        admin.refreshTokenHash = hashToken(newRefresh);
        await admin.save();

        res.json({
          success: true,
          data: { accessToken, refreshToken: newRefresh },
        });
        return;
      }

      throw new AppError('Invalid token role', 401, 'INVALID_REFRESH_TOKEN');
    } catch (err) {
      if (err instanceof AppError) {
        next(err);
        return;
      }
      next(new AppError('Invalid or expired refresh token', 401, 'INVALID_REFRESH_TOKEN'));
    }
  }
);

// 5. Logout (revoke refresh token)
router.post('/logout', authenticate, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    if (req.auth?.role === 'RETAILER') {
      await Retailer.findByIdAndUpdate(req.auth.id, { refreshTokenHash: null });
    } else if (req.auth?.role === 'ADMIN') {
      await Admin.findByIdAndUpdate(req.auth.id, { refreshTokenHash: null });
    }
    res.json({ success: true, message: 'Logged out successfully' });
  } catch (err) {
    next(err);
  }
});

// 6. Admin Login
router.post(
  '/admin/login',
  authLimiter,
  validateBody(adminLoginSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { email, password } = req.body;
      const admin = await Admin.findOne({ email: email.toLowerCase() }).select(
        '+passwordHash +refreshTokenHash'
      );

      if (!admin || !admin.isActive) {
        throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
      }

      const valid = await bcrypt.compare(password, admin.passwordHash);
      if (!valid) {
        throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
      }

      const accessToken = signAccessToken({
        sub: admin._id.toString(),
        role: 'ADMIN',
        adminRole: admin.role,
      });
      const { token: refreshToken } = signRefreshToken({
        sub: admin._id.toString(),
        role: 'ADMIN',
      });

      admin.refreshTokenHash = hashToken(refreshToken);
      admin.lastLoginAt = new Date();
      await admin.save();

      await logAudit({
        actorRole: 'ADMIN',
        actorId: admin._id,
        action: 'ADMIN_LOGIN',
        targetModel: 'Admin',
        targetId: admin._id.toString(),
        ipAddress: req.ip,
      });

      res.json({
        success: true,
        data: {
          accessToken,
          refreshToken,
          admin: {
            _id: admin._id,
            name: admin.name,
            email: admin.email,
            role: admin.role,
          },
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
