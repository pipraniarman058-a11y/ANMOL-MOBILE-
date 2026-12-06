import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import {
  authenticate,
  AuthenticatedRequest,
  requireApprovedRetailer,
  requireRetailer,
} from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { Address } from '../models/Address';
import { Retailer } from '../models/Retailer';
import { CreditTransaction } from '../models/CreditTransaction';
import { Payment } from '../models/Payment';
import { ensureCreditAccount } from '../services/creditService';
import { AppError } from '../utils/errors';
import { formatDisplayWhatsappPhone } from '../utils/whatsapp';

const router = Router();

router.use(authenticate, requireRetailer);

const updateProfileSchema = z.object({
  ownerName: z.string().trim().min(2).max(100).optional(),
  email: z.string().trim().email().optional().or(z.literal('')),
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, 'Invalid GSTIN format')
    .optional()
    .or(z.literal('')),
  businessNotes: z.string().trim().max(500).optional(),
});

const addressSchema = z.object({
  label: z.enum(['SHOP', 'WAREHOUSE', 'OTHER']).default('SHOP'),
  recipientName: z.string().trim().min(2).max(100),
  phone: z.string().regex(/^[6-9]\d{9}$/, 'Invalid 10-digit mobile number'),
  line1: z.string().trim().min(3).max(200),
  line2: z.string().trim().max(200).optional(),
  landmark: z.string().trim().max(120).optional(),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  pincode: z.string().regex(/^[1-9][0-9]{5}$/, 'Invalid 6-digit pincode'),
  isDefault: z.boolean().optional(),
});

// Available to any registered retailer (including PENDING/REJECTED so Approval Pending screen works)
router.get('/me', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const retailer = await Retailer.findById(req.retailer!._id).populate('defaultAddress');
    res.json({
      success: true,
      data: {
        retailer,
        support: {
          businessName: 'ANMOL MOBILE Wholesale Desk',
          phone: formatDisplayWhatsappPhone(),
          whatsapp: formatDisplayWhatsappPhone(),
          email: 'support@anmolmobile.in',
          hours: 'Mon–Sat, 10:00 AM – 8:00 PM IST',
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/me',
  validateBody(updateProfileSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const updates = req.body;
      const retailer = await Retailer.findByIdAndUpdate(
        req.retailer!._id,
        {
          ...(updates.ownerName ? { ownerName: updates.ownerName } : {}),
          ...(updates.email !== undefined ? { email: updates.email || undefined } : {}),
          ...(updates.gstin !== undefined ? { gstin: updates.gstin || undefined } : {}),
          ...(updates.businessNotes !== undefined ? { businessNotes: updates.businessNotes } : {}),
        },
        { new: true, runValidators: true }
      );
      res.json({ success: true, data: { retailer } });
    } catch (err) {
      next(err);
    }
  }
);

// Addresses CRUD (Approved retailers)
router.get(
  '/addresses',
  requireApprovedRetailer,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const addresses = await Address.find({ retailer: req.retailer!._id }).sort({
        isDefault: -1,
        createdAt: -1,
      });
      res.json({ success: true, data: { addresses } });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/addresses',
  requireApprovedRetailer,
  validateBody(addressSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      if (req.body.isDefault) {
        await Address.updateMany({ retailer: req.retailer!._id }, { isDefault: false });
      }
      const address = await Address.create({
        ...req.body,
        retailer: req.retailer!._id,
      });
      if (address.isDefault) {
        await Retailer.findByIdAndUpdate(req.retailer!._id, { defaultAddress: address._id });
      }
      res.status(201).json({ success: true, data: { address } });
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/addresses/:id',
  requireApprovedRetailer,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const address = await Address.findOneAndDelete({
        _id: req.params.id,
        retailer: req.retailer!._id,
      });
      if (!address) {
        throw new AppError('Address not found', 404, 'ADDRESS_NOT_FOUND');
      }
      res.json({ success: true, message: 'Address removed' });
    } catch (err) {
      next(err);
    }
  }
);

// Credit / Udhaar Dashboard (Approved retailers)
router.get(
  '/credit',
  requireApprovedRetailer,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const account = await ensureCreditAccount(req.retailer!._id);
      const transactions = await CreditTransaction.find({ retailer: req.retailer!._id })
        .populate('order', 'orderNumber totalAmount orderStatus')
        .populate('payment', 'receiptNumber method paidAt')
        .sort({ createdAt: -1 })
        .limit(50);

      res.json({
        success: true,
        data: {
          creditAccount: account,
          transactions,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

// Payment History & Receipts (Approved retailers)
router.get(
  '/payments',
  requireApprovedRetailer,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const payments = await Payment.find({ retailer: req.retailer!._id })
        .populate('order', 'orderNumber totalAmount paymentMethod orderStatus')
        .sort({ createdAt: -1 })
        .limit(100);

      res.json({
        success: true,
        data: { payments },
      });
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/payments/:id/receipt',
  requireApprovedRetailer,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const payment = await Payment.findOne({
        _id: req.params.id,
        retailer: req.retailer!._id,
      })
        .populate('order', 'orderNumber items subtotal gstAmount shippingFee totalAmount')
        .populate('retailer', 'ownerName shopName mobile gstin city state');

      if (!payment) {
        throw new AppError('Payment receipt not found', 404, 'RECEIPT_NOT_FOUND');
      }

      res.json({
        success: true,
        data: {
          seller: {
            name: 'ANMOL MOBILE',
            tagline: 'Authorized B2B Wholesale Mobile Accessories',
            supportPhone: '+91-9876543210',
          },
          payment,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
