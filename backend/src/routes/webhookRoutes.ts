import { Router, Request, Response, NextFunction } from 'express';
import { verifyRazorpayWebhookSignature } from '../config/razorpay';
import { Order } from '../models/Order';
import { Payment } from '../models/Payment';
import { generateReceiptNumber } from '../utils/generators';
import { logAudit } from '../utils/audit';
import { AppError } from '../utils/errors';

const router = Router();

interface RawBodyRequest extends Request {
  rawBody?: Buffer;
}

router.post('/razorpay', async (req: RawBodyRequest, res: Response, next: NextFunction) => {
  try {
    const signature = req.headers['x-razorpay-signature'];
    if (typeof signature !== 'string' || !req.rawBody) {
      throw new AppError('Missing webhook signature or body', 400, 'WEBHOOK_SIGNATURE_MISSING');
    }

    const valid = verifyRazorpayWebhookSignature(req.rawBody, signature);
    if (!valid) {
      throw new AppError('Invalid Razorpay webhook signature', 401, 'WEBHOOK_SIGNATURE_INVALID');
    }

    const event = req.body as {
      event: string;
      payload?: {
        payment?: {
          entity?: {
            id: string;
            order_id: string;
            amount: number;
            status: string;
          };
        };
      };
    };

    const paymentEntity = event.payload?.payment?.entity;

    if (event.event === 'payment.captured' && paymentEntity) {
      const order = await Order.findOne({ razorpayOrderId: paymentEntity.order_id });
      if (order) {
        const existing = await Payment.findOne({
          gatewayPaymentId: paymentEntity.id,
          status: 'COMPLETED',
        });

        if (!existing) {
          const paidRupees = Number((paymentEntity.amount / 100).toFixed(2));
          const payment = await Payment.create({
            receiptNumber: generateReceiptNumber(),
            order: order._id,
            retailer: order.retailer,
            amount: paidRupees,
            method: 'RAZORPAY',
            type: 'ORDER_PAYMENT',
            status: 'COMPLETED',
            gatewayOrderId: paymentEntity.order_id,
            gatewayPaymentId: paymentEntity.id,
            verifiedByServer: true,
            notes: 'Captured via Razorpay Webhook',
            paidAt: new Date(),
          });

          order.paidAmount = Math.min(order.totalAmount, order.paidAmount + paidRupees);
          order.paymentStatus = order.paidAmount >= order.totalAmount ? 'PAID' : 'PARTIAL';
          if (order.orderStatus === 'PENDING') {
            order.orderStatus = 'CONFIRMED';
            order.statusHistory.push({
              status: 'CONFIRMED',
              note: `Payment captured via webhook (${payment.receiptNumber})`,
              updatedByRole: 'SYSTEM',
              timestamp: new Date(),
            });
          }
          await order.save();

          await logAudit({
            actorRole: 'SYSTEM',
            action: 'RAZORPAY_WEBHOOK_CAPTURED',
            targetModel: 'Order',
            targetId: order._id.toString(),
            metadata: {
              paymentId: paymentEntity.id,
              receiptNumber: payment.receiptNumber,
              amount: paidRupees,
            },
          });
        }
      }
    } else if (event.event === 'payment.failed' && paymentEntity) {
      const order = await Order.findOne({ razorpayOrderId: paymentEntity.order_id });
      if (order && order.paymentStatus !== 'PAID') {
        order.paymentStatus = 'FAILED';
        await order.save();
      }
    }

    res.json({ success: true, received: true });
  } catch (err) {
    next(err);
  }
});

export default router;
