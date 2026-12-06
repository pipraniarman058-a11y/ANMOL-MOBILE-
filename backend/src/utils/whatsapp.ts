import crypto from 'crypto';
import { env } from '../config/env';
import { IOrder, Order } from '../models/Order';
import { Retailer } from '../models/Retailer';

export interface WhatsappOrderNotification {
  adminNumber: string;
  displayPhone: string;
  messageText: string;
  waUrl: string;
  appDeepLink: string;
  pdfPath: string;
  pdfShareUrl?: string;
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

export function createOrderPdfSignature(orderId: string, retailerId: string): string {
  return crypto
    .createHmac('sha256', env.JWT_ACCESS_SECRET)
    .update(`${orderId}:${retailerId}`)
    .digest('hex')
    .slice(0, 24);
}

export function verifyOrderPdfSignature(orderId: string, retailerId: string, sig: string): boolean {
  if (!sig || typeof sig !== 'string') return false;
  const expected = createOrderPdfSignature(orderId, retailerId);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(sig, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function buildOrderWhatsappMessage(params: {
  order: IOrder;
  retailer?: { shopName?: string; ownerName?: string; mobile?: string; city?: string } | null;
  recentOrders?: Array<Pick<IOrder, 'orderNumber' | 'totalAmount' | 'orderStatus' | 'paymentMethod' | 'createdAt'>>;
  totalOrderCount?: number;
  pdfShareUrl?: string;
}): string {
  const { order, retailer, recentOrders = [], totalOrderCount, pdfShareUrl } = params;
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
    .slice(0, 5);

  const countLabel = typeof totalOrderCount === 'number' ? totalOrderCount : historyOrders.length + 1;

  const historyLines =
    historyOrders.length > 0
      ? [
          '',
          `*Retailer Order History (Total ${countLabel} orders, Last ${historyOrders.length}):*`,
          ...historyOrders.map(
            (h) =>
              `- #${h.orderNumber} | Rs.${h.totalAmount.toLocaleString('en-IN')} | ${h.paymentMethod} | ${h.orderStatus} (${new Date(h.createdAt).toLocaleDateString('en-IN')})`
          ),
        ]
      : ['', `*Retailer Order History:* Total ${countLabel} order (First order from this retailer)`];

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
    ...(pdfShareUrl ? ['', `*ANMOL MOBILE Order History PDF:* ${pdfShareUrl}`] : []),
  ];

  return lines.join('\n');
}

export async function buildOrderWhatsappNotification(
  order: IOrder,
  retailerId: string,
  publicBaseUrl?: string
): Promise<WhatsappOrderNotification> {
  const adminNumber = normalizeWhatsappNumber(env.ADMIN_WHATSAPP_NUMBER);
  const displayPhone = formatDisplayWhatsappPhone(adminNumber);
  const orderId = order._id.toString();
  const sig = createOrderPdfSignature(orderId, retailerId);
  const pdfPath = `/api/orders/shared-pdf/${orderId}?sig=${sig}`;
  const cleanBase = publicBaseUrl ? publicBaseUrl.replace(/\/$/, '') : '';
  const pdfShareUrl = cleanBase ? `${cleanBase}${pdfPath}` : undefined;

  const [retailer, recentOrders, totalOrderCount] = await Promise.all([
    Retailer.findById(retailerId).select('shopName ownerName mobile city').lean(),
    Order.find({ retailer: retailerId })
      .sort({ createdAt: -1 })
      .limit(6)
      .select('orderNumber totalAmount orderStatus paymentMethod createdAt')
      .lean(),
    Order.countDocuments({ retailer: retailerId }),
  ]);

  const messageText = buildOrderWhatsappMessage({
    order,
    retailer,
    recentOrders,
    totalOrderCount,
    pdfShareUrl,
  });
  const encoded = encodeURIComponent(messageText);
  const waUrl = `https://wa.me/${adminNumber}?text=${encoded}`;
  const appDeepLink = `whatsapp://send?phone=${adminNumber}&text=${encoded}`;

  return {
    adminNumber,
    displayPhone,
    messageText,
    waUrl,
    appDeepLink,
    pdfPath,
    pdfShareUrl,
    dispatchedViaApi: false,
  };
}

export async function notifyAdminOrderOnWhatsapp(
  order: IOrder,
  retailerId: string,
  publicBaseUrl?: string
): Promise<WhatsappOrderNotification> {
  const notification = await buildOrderWhatsappNotification(order, retailerId, publicBaseUrl);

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
          pdfShareUrl: notification.pdfShareUrl,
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
