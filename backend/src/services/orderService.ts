import { Types } from 'mongoose';
import { Cart } from '../models/Cart';
import { Product } from '../models/Product';
import { Address } from '../models/Address';
import { Retailer } from '../models/Retailer';
import { Order, IOrder, IOrderItem, OrderStatus, PaymentMethod } from '../models/Order';
import { Payment } from '../models/Payment';
import { AppError } from '../utils/errors';
import { generateOrderNumber, generateReceiptNumber } from '../utils/generators';
import { debitCreditForOrder, reverseCreditForCancelledOrder } from './creditService';
import { getRazorpayClient, verifyRazorpayPaymentSignature } from '../config/razorpay';
import { isRazorpayConfigured, env } from '../config/env';
import { emitProductUpdated } from '../config/socket';
import { logAudit } from '../utils/audit';
import { buildOrderHistoryPdf } from '../utils/pdfCatalog';
import {
  buildOrderWhatsappNotification,
  formatDisplayWhatsappPhone,
  notifyAdminOrderOnWhatsapp,
  WhatsappOrderNotification,
} from '../utils/whatsapp';

export interface OrderPricingSummary {
  items: IOrderItem[];
  subtotal: number;
  gstAmount: number;
  shippingFee: number;
  totalAmount: number;
}

/**
 * Computes authoritative pricing from MongoDB Product records.
 * Never trusts client-provided unit prices or totals.
 */
export async function computeCartOrItemsSummary(
  requestedItems: Array<{ productId: string; quantity: number }>
): Promise<OrderPricingSummary> {
  if (!requestedItems.length) {
    throw new AppError('Cart is empty', 400, 'EMPTY_CART');
  }

  const productIds = requestedItems.map((i) => i.productId);
  const products = await Product.find({
    _id: { $in: productIds },
    isActive: true,
  });

  const productMap = new Map(products.map((p) => [p._id.toString(), p]));
  const orderItems: IOrderItem[] = [];
  let subtotal = 0;
  let gstAmount = 0;

  for (const reqItem of requestedItems) {
    const product = productMap.get(reqItem.productId);
    if (!product) {
      throw new AppError(
        `Product ${reqItem.productId} is unavailable or inactive`,
        400,
        'PRODUCT_UNAVAILABLE'
      );
    }

    if (reqItem.quantity < product.minOrderQty) {
      throw new AppError(
        `Minimum order quantity for "${product.name}" is ${product.minOrderQty} ${product.unit}`,
        400,
        'MOQ_NOT_MET',
        { productId: product._id.toString(), minOrderQty: product.minOrderQty }
      );
    }

    if (product.stock < reqItem.quantity) {
      throw new AppError(
        `Insufficient stock for "${product.name}". Available: ${product.stock}`,
        400,
        'INSUFFICIENT_STOCK',
        { productId: product._id.toString(), availableStock: product.stock }
      );
    }

    const lineSubtotal = Number((product.wholesalePrice * reqItem.quantity).toFixed(2));
    const lineGst = Number(((lineSubtotal * product.gstPercent) / 100).toFixed(2));
    const lineTotal = Number((lineSubtotal + lineGst).toFixed(2));

    subtotal += lineSubtotal;
    gstAmount += lineGst;

    orderItems.push({
      product: product._id,
      sku: product.sku,
      name: product.name,
      imageUrl: product.images[0]?.url,
      unitPrice: product.wholesalePrice,
      gstPercent: product.gstPercent,
      quantity: reqItem.quantity,
      lineSubtotal,
      lineGst,
      lineTotal,
    });
  }

  subtotal = Number(subtotal.toFixed(2));
  gstAmount = Number(gstAmount.toFixed(2));
  // Free wholesale freight above ₹5,000, otherwise flat ₹150
  const shippingFee = subtotal >= 5000 ? 0 : 150;
  const totalAmount = Number((subtotal + gstAmount + shippingFee).toFixed(2));

  return { items: orderItems, subtotal, gstAmount, shippingFee, totalAmount };
}

async function reserveStockAtomically(items: IOrderItem[]): Promise<void> {
  const reserved: Array<{ productId: Types.ObjectId; quantity: number }> = [];
  try {
    for (const item of items) {
      const updated = await Product.findOneAndUpdate(
        {
          _id: item.product,
          isActive: true,
          stock: { $gte: item.quantity },
        },
        { $inc: { stock: -item.quantity } },
        { new: true }
      );

      if (!updated) {
        throw new AppError(
          `Insufficient stock while reserving "${item.name}"`,
          409,
          'INSUFFICIENT_STOCK'
        );
      }
      reserved.push({ productId: item.product, quantity: item.quantity });
    }
    const populatedProducts = await Product.find({
      _id: { $in: reserved.map((r) => r.productId) },
    }).populate('category', 'name slug');
    for (const p of populatedProducts) {
      emitProductUpdated(p.toObject());
    }
  } catch (err) {
    // Rollback already reserved items on partial failure
    for (const r of reserved) {
      await Product.updateOne({ _id: r.productId }, { $inc: { stock: r.quantity } });
    }
    throw err;
  }
}

async function restoreStock(items: IOrderItem[]): Promise<void> {
  for (const item of items) {
    const restored = await Product.findByIdAndUpdate(
      item.product,
      { $inc: { stock: item.quantity } },
      { new: true }
    ).populate('category', 'name slug');
    if (restored) {
      emitProductUpdated(restored.toObject());
    }
  }
}

export async function createRetailerOrder(params: {
  retailerId: string;
  addressId: string;
  paymentMethod: PaymentMethod;
  notes?: string;
  publicBaseUrl?: string;
}): Promise<{
  order: IOrder;
  razorpay?: { orderId: string; amount: number; currency: string; keyId: string };
  whatsappNotification: WhatsappOrderNotification;
}> {
  const address = await Address.findOne({
    _id: params.addressId,
    retailer: params.retailerId,
  });
  if (!address) {
    throw new AppError('Delivery address not found', 404, 'ADDRESS_NOT_FOUND');
  }

  const cart = await Cart.findOne({ retailer: params.retailerId });
  if (!cart || cart.items.length === 0) {
    throw new AppError('Your wholesale cart is empty', 400, 'EMPTY_CART');
  }

  const summary = await computeCartOrItemsSummary(
    cart.items.map((i) => ({ productId: i.product.toString(), quantity: i.quantity }))
  );

  // Reserve stock atomically before creating order
  await reserveStockAtomically(summary.items);

  const orderId = new Types.ObjectId();
  const orderNumber = generateOrderNumber();

  try {
    if (params.paymentMethod === 'UDHAAR') {
      await debitCreditForOrder({
        retailerId: params.retailerId,
        orderId,
        orderNumber,
        amount: summary.totalAmount,
      });
    }

    let razorpayData:
      | { orderId: string; amount: number; currency: string; keyId: string }
      | undefined;

    if (params.paymentMethod === 'RAZORPAY') {
      if (!isRazorpayConfigured) {
        throw new AppError(
          'Online payment gateway (Razorpay) is not configured on the server',
          503,
          'PAYMENT_GATEWAY_NOT_CONFIGURED'
        );
      }
      const rzp = getRazorpayClient();
      const amountInPaise = Math.round(summary.totalAmount * 100);
      const rzpOrder = await rzp.orders.create({
        amount: amountInPaise,
        currency: 'INR',
        receipt: orderNumber,
        notes: {
          orderNumber,
          retailerId: params.retailerId,
        },
      });

      razorpayData = {
        orderId: rzpOrder.id,
        amount: amountInPaise,
        currency: 'INR',
        keyId: env.RAZORPAY_KEY_ID,
      };
    }

    const order = await Order.create({
      _id: orderId,
      orderNumber,
      retailer: params.retailerId,
      items: summary.items,
      deliveryAddress: {
        addressId: address._id,
        label: address.label,
        recipientName: address.recipientName,
        phone: address.phone,
        line1: address.line1,
        line2: address.line2,
        landmark: address.landmark,
        city: address.city,
        state: address.state,
        pincode: address.pincode,
      },
      subtotal: summary.subtotal,
      gstAmount: summary.gstAmount,
      shippingFee: summary.shippingFee,
      totalAmount: summary.totalAmount,
      paymentMethod: params.paymentMethod,
      paymentStatus: 'PENDING',
      paidAmount: 0,
      orderStatus: params.paymentMethod === 'UDHAAR' ? 'CONFIRMED' : 'PENDING',
      statusHistory: [
        {
          status: params.paymentMethod === 'UDHAAR' ? 'CONFIRMED' : 'PENDING',
          note:
            params.paymentMethod === 'UDHAAR'
              ? 'Order placed and confirmed using approved Udhaar credit'
              : `Order created (${params.paymentMethod})`,
          updatedByRole: 'RETAILER',
          updatedBy: new Types.ObjectId(params.retailerId),
          timestamp: new Date(),
        },
      ],
      razorpayOrderId: razorpayData?.orderId,
      notes: params.notes,
    });

    // Clear cart after order creation
    cart.items = [];
    await cart.save();

    await logAudit({
      actorRole: 'RETAILER',
      actorId: params.retailerId,
      action: 'PLACE_ORDER',
      targetModel: 'Order',
      targetId: order._id.toString(),
      metadata: {
        orderNumber: order.orderNumber,
        paymentMethod: order.paymentMethod,
        totalAmount: order.totalAmount,
      },
    });

    const whatsappNotification =
      params.paymentMethod === 'RAZORPAY'
        ? await buildOrderWhatsappNotification(order, params.retailerId, params.publicBaseUrl)
        : await notifyAdminOrderOnWhatsapp(order, params.retailerId, params.publicBaseUrl);

    return { order, razorpay: razorpayData, whatsappNotification };
  } catch (err) {
    // Compensating rollback for stock (and credit if Udhaar had succeeded)
    await restoreStock(summary.items);
    if (params.paymentMethod === 'UDHAAR') {
      await reverseCreditForCancelledOrder({
        retailerId: params.retailerId,
        orderId,
        orderNumber,
        amount: summary.totalAmount,
      }).catch(() => undefined);
    }
    throw err;
  }
}

export async function verifyAndConfirmRazorpayOrderPayment(params: {
  retailerId: string;
  orderId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
  publicBaseUrl?: string;
}): Promise<{
  order: IOrder;
  payment: InstanceType<typeof Payment>;
  whatsappNotification?: WhatsappOrderNotification;
}> {
  const order = await Order.findOne({ _id: params.orderId, retailer: params.retailerId });
  if (!order) {
    throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
  }

  if (order.paymentMethod !== 'RAZORPAY') {
    throw new AppError('Order payment method is not Razorpay', 400, 'INVALID_PAYMENT_METHOD');
  }

  if (order.razorpayOrderId !== params.razorpayOrderId) {
    throw new AppError('Razorpay order ID mismatch', 400, 'PAYMENT_ORDER_MISMATCH');
  }

  // Idempotent return if already verified
  const existingPayment = await Payment.findOne({
    order: order._id,
    gatewayPaymentId: params.razorpayPaymentId,
    status: 'COMPLETED',
  });
  if (existingPayment) {
    return { order, payment: existingPayment };
  }

  const isValid = verifyRazorpayPaymentSignature({
    razorpayOrderId: params.razorpayOrderId,
    razorpayPaymentId: params.razorpayPaymentId,
    razorpaySignature: params.razorpaySignature,
  });

  if (!isValid) {
    await Payment.create({
      receiptNumber: generateReceiptNumber(),
      order: order._id,
      retailer: order.retailer,
      amount: order.totalAmount,
      method: 'RAZORPAY',
      type: 'ORDER_PAYMENT',
      status: 'FAILED',
      gatewayOrderId: params.razorpayOrderId,
      gatewayPaymentId: params.razorpayPaymentId,
      gatewaySignature: params.razorpaySignature,
      verifiedByServer: false,
      notes: 'Signature verification failed',
    });

    throw new AppError('Invalid Razorpay payment signature', 400, 'INVALID_PAYMENT_SIGNATURE');
  }

  const payment = await Payment.create({
    receiptNumber: generateReceiptNumber(),
    order: order._id,
    retailer: order.retailer,
    amount: order.totalAmount,
    method: 'RAZORPAY',
    type: 'ORDER_PAYMENT',
    status: 'COMPLETED',
    gatewayOrderId: params.razorpayOrderId,
    gatewayPaymentId: params.razorpayPaymentId,
    gatewaySignature: params.razorpaySignature,
    verifiedByServer: true,
    notes: 'Verified via server HMAC signature check',
    paidAt: new Date(),
  });

  order.paymentStatus = 'PAID';
  order.paidAmount = order.totalAmount;
  if (order.orderStatus === 'PENDING') {
    order.orderStatus = 'CONFIRMED';
    order.statusHistory.push({
      status: 'CONFIRMED',
      note: `Online payment verified (${payment.receiptNumber})`,
      updatedByRole: 'SYSTEM',
      timestamp: new Date(),
    });
  }
  await order.save();

  await logAudit({
    actorRole: 'RETAILER',
    actorId: params.retailerId,
    action: 'RAZORPAY_PAYMENT_VERIFIED',
    targetModel: 'Order',
    targetId: order._id.toString(),
    metadata: {
      receiptNumber: payment.receiptNumber,
      razorpayPaymentId: params.razorpayPaymentId,
      amount: order.totalAmount,
    },
  });

  const whatsappNotification = await notifyAdminOrderOnWhatsapp(
    order,
    params.retailerId,
    params.publicBaseUrl
  );

  return { order, payment, whatsappNotification };
}

export async function generateOrderHistoryPdfBuffer(order: IOrder): Promise<Buffer> {
  const retailerId = order.retailer.toString();
  const [retailer, recentOrders, totalOrderCount] = await Promise.all([
    Retailer.findById(retailerId).select('shopName ownerName mobile city state').lean(),
    Order.find({ retailer: retailerId })
      .sort({ createdAt: -1 })
      .limit(20)
      .select('orderNumber totalAmount orderStatus paymentMethod paymentStatus createdAt items')
      .lean(),
    Order.countDocuments({ retailer: retailerId }),
  ]);

  return buildOrderHistoryPdf({
    order,
    retailer,
    recentOrders,
    totalOrderCount,
    adminWhatsappDisplay: formatDisplayWhatsappPhone(),
  });
}

const VALID_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ['CONFIRMED', 'PACKED', 'CANCELLED'],
  CONFIRMED: ['PACKED', 'SHIPPED', 'CANCELLED'],
  PACKED: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};

export async function updateOrderStatusByAdmin(params: {
  orderId: string;
  adminId: string;
  newStatus: OrderStatus;
  note?: string;
}): Promise<IOrder> {
  const order = await Order.findById(params.orderId);
  if (!order) {
    throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
  }

  if (order.orderStatus === params.newStatus) {
    return order;
  }

  const allowed = VALID_TRANSITIONS[order.orderStatus] || [];
  if (!allowed.includes(params.newStatus)) {
    throw new AppError(
      `Cannot transition order from ${order.orderStatus} to ${params.newStatus}`,
      400,
      'INVALID_STATUS_TRANSITION'
    );
  }

  if (params.newStatus === 'CANCELLED') {
    await restoreStock(order.items);
    if (order.paymentMethod === 'UDHAAR') {
      await reverseCreditForCancelledOrder({
        retailerId: order.retailer.toString(),
        orderId: order._id,
        orderNumber: order.orderNumber,
        amount: order.totalAmount - order.paidAmount,
        adminId: params.adminId,
      });
    }
    order.cancelledReason = params.note || 'Cancelled by admin';
  }

  order.orderStatus = params.newStatus;
  order.statusHistory.push({
    status: params.newStatus,
    note: params.note,
    updatedByRole: 'ADMIN',
    updatedBy: new Types.ObjectId(params.adminId),
    timestamp: new Date(),
  });
  await order.save();

  await logAudit({
    actorRole: 'ADMIN',
    actorId: params.adminId,
    action: 'UPDATE_ORDER_STATUS',
    targetModel: 'Order',
    targetId: order._id.toString(),
    metadata: { orderNumber: order.orderNumber, newStatus: params.newStatus, note: params.note },
  });

  return order;
}
