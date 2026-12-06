import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import {
  authenticate,
  AuthenticatedRequest,
  requireApprovedRetailer,
} from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { Order } from '../models/Order';
import {
  createRetailerOrder,
  verifyAndConfirmRazorpayOrderPayment,
} from '../services/orderService';
import { AppError } from '../utils/errors';
import { buildOrderWhatsappNotification } from '../utils/whatsapp';

const router = Router();
router.use(authenticate, requireApprovedRetailer);

const placeOrderSchema = z.object({
  addressId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Valid delivery address is required'),
  paymentMethod: z.enum(['RAZORPAY', 'CASH', 'UDHAAR']),
  notes: z.string().trim().max(500).optional(),
});

const verifyRazorpaySchema = z.object({
  orderId: z.string().regex(/^[0-9a-fA-F]{24}$/),
  razorpayOrderId: z.string().min(5),
  razorpayPaymentId: z.string().min(5),
  razorpaySignature: z.string().min(10),
});

router.post(
  '/',
  validateBody(placeOrderSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const result = await createRetailerOrder({
        retailerId: req.retailer!._id.toString(),
        addressId: req.body.addressId,
        paymentMethod: req.body.paymentMethod,
        notes: req.body.notes,
      });

      res.status(201).json({
        success: true,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/verify-razorpay',
  validateBody(verifyRazorpaySchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const result = await verifyAndConfirmRazorpayOrderPayment({
        retailerId: req.retailer!._id.toString(),
        orderId: req.body.orderId,
        razorpayOrderId: req.body.razorpayOrderId,
        razorpayPaymentId: req.body.razorpayPaymentId,
        razorpaySignature: req.body.razorpaySignature,
      });

      res.json({
        success: true,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const filter: Record<string, unknown> = { retailer: req.retailer!._id };
    if (status) filter.orderStatus = status;

    const orders = await Order.find(filter).sort({ createdAt: -1 }).limit(100);
    res.json({ success: true, data: { orders } });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const order = await Order.findOne({
      _id: req.params.id,
      retailer: req.retailer!._id,
    });
    if (!order) {
      throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
    }
    const whatsappNotification = await buildOrderWhatsappNotification(
      order,
      req.retailer!._id.toString()
    );
    res.json({ success: true, data: { order, whatsappNotification } });
  } catch (err) {
    next(err);
  }
});

export default router;
