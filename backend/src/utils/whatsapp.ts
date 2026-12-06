import { env } from '../config/env';
import { IOrder, Order } from '../models/Order';
import { Retailer } from '../models/Retailer';

export interface WhatsappOrderNotification {
  adminNumber: string;
  displayPhone: string;
  messageText: string;
  waUrl: string;
  dispatchedViaApi: boolean;
}

export function normalizeWhatsappNumber(raw?: string): string {
  const digits = (raw || env.ADMIN_WHATSAPP_NUMBER || '918487864597').replace(/\D/g, '');
  if (!digits) return '918487864597';
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export function formatDisplayWhatsappPhone(raw?: string): string {
  const normalized = normalizeWhatsappNumber(raw);
  if (normalized.length === 12 && normalized.startsWith('91')) {
    return `+91-${normalized.slice(2)}`;
  }
  return `+${normalized}`;
}

export function buildOrderWhatsappMessage(params: {
  order: IOrder;
  retailer?: { shopName?: string; ownerName?: string; mobile?: string; city?: string } | null;
  recentOrders?: Array<Pick<IOrder, 'orderNumber' | 'totalAmount' | 'orderStatus' | 'paymentMethod' | 'createdAt'>>;
}): string {
  const { order, retailer, recentOrders = [] } = params;
  const shopName = retailer?.shopName || order.deliveryAddress.recipientName || 'Retailer';
  const ownerName = retailer?.ownerName || order.deliveryAddress.recipientName || '';
  const mobile = retailer?.mobile || order.deliveryAddress.phone || '';
  const placedAt = new Date(order.createdAt).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  const itemLines = order.items.map(
    (item, idx) =>
      `${idx + 1}. ${item.name} (${item.sku})\n   ${item.quantity} x Rs.${item.unitPrice.toLocaleString('en-IN')} = Rs.${item.lineSubtotal.toLocaleString('en-IN')}`
  );

  const historyOrders = recentOrders
    .filter((o) => o.orderNumber !== order.orderNumber)
    .slice(0, 4);

  const historyLines =
    historyOrders.length > 0
      ? [
          '',
          `*Retailer Previous Order History (${historyOrders.length}):*`,
          ...historyOrders.map(
            (h) =>
              `- #${h.orderNumber} | Rs.${h.totalAmount.toLocaleString('en-IN')} | ${h.paymentMethod} | ${h.orderStatus} (${new Date(h.createdAt).toLocaleDateString('en-IN')})`
          ),
        ]
      : ['', '*Retailer Order History:* First order from this retailer'];

  const lines = [
    '*ANMOL MOBILE - WHOLESALE ORDER*',
    `Order No: #${order.orderNumber}`,
    `Date: ${placedAt}`,
    `Status: ${order.orderStatus} | Payment: ${order.paymentMethod} (${order.paymentStatus})`,
    '',
    `*Retailer:* ${shopName}${ownerName ? ` (${ownerName})` : ''}`,
    `Mobile: ${mobile}`,
    `Address: ${order.deliveryAddress.line1}, ${order.deliveryAddress.city}, ${order.deliveryAddress.state} - ${order.deliveryAddress.pincode}`,
    '',
    `*Ordered Items (${order.items.length}):*`,
    ...itemLines,
    '',
    `Subtotal: Rs.${order.subtotal.toLocaleString('en-IN')}`,
    `Freight: ${order.shippingFee === 0 ? 'FREE' : `Rs.${order.shippingFee.toLocaleString('en-IN')}`}`,
    `*Grand Total: Rs.${order.totalAmount.toLocaleString('en-IN')}*`,
    ...(order.notes ? [`Notes: ${order.notes}`] : []),
    ...historyLines,
  ];

  return lines.join('\n');
}

export async function buildOrderWhatsappNotification(
  order: IOrder,
  retailerId: string
): Promise<WhatsappOrderNotification> {
  const adminNumber = normalizeWhatsappNumber(env.ADMIN_WHATSAPP_NUMBER);
  const displayPhone = formatDisplayWhatsappPhone(adminNumber);

  const [retailer, recentOrders] = await Promise.all([
    Retailer.findById(retailerId).select('shopName ownerName mobile city').lean(),
    Order.find({ retailer: retailerId })
      .sort({ createdAt: -1 })
      .limit(5)
      .select('orderNumber totalAmount orderStatus paymentMethod createdAt')
      .lean(),
  ]);

  const messageText = buildOrderWhatsappMessage({
    order,
    retailer,
    recentOrders,
  });
  const waUrl = `https://wa.me/${adminNumber}?text=${encodeURIComponent(messageText)}`;

  return {
    adminNumber,
    displayPhone,
    messageText,
    waUrl,
    dispatchedViaApi: false,
  };
}

export async function notifyAdminOrderOnWhatsapp(
  order: IOrder,
  retailerId: string
): Promise<WhatsappOrderNotification> {
  const notification = await buildOrderWhatsappNotification(order, retailerId);

  try {
    if (env.WHATSAPP_CLOUD_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID) {
      const resp = await fetch(
        `https://graph.facebook.com/v20.0/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${env.WHATSAPP_CLOUD_TOKEN}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: notification.adminNumber,
            type: 'text',
            text: { body: notification.messageText },
          }),
        }
      );
      if (resp.ok) {
        notification.dispatchedViaApi = true;
      }
    } else if (env.WHATSAPP_WEBHOOK_URL) {
      const resp = await fetch(env.WHATSAPP_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: notification.adminNumber,
          orderNumber: order.orderNumber,
          orderId: order._id.toString(),
          totalAmount: order.totalAmount,
          paymentMethod: order.paymentMethod,
          message: notification.messageText,
          waUrl: notification.waUrl,
        }),
      });
      if (resp.ok) {
        notification.dispatchedViaApi = true;
      }
    }
  } catch (err) {
    console.warn('[ANMOL MOBILE WHATSAPP]', err instanceof Error ? err.message : err);
  }

  return notification;
}
