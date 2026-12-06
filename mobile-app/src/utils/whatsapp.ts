import { Linking, Platform } from 'react-native';
import { Order } from '../types';

export interface WhatsappNotificationPayload {
  adminNumber?: string;
  displayPhone?: string;
  messageText?: string;
  waUrl?: string;
  appDeepLink?: string;
  dispatchedViaApi?: boolean;
}

export function buildOrderHistoryWhatsappMessage(params: {
  order: Order;
  recentOrders?: Order[];
  shopName?: string;
  ownerName?: string;
  mobile?: string;
}): string {
  const { order, recentOrders = [], shopName, ownerName, mobile } = params;
  const placedAt = new Date(order.createdAt).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const historyOrders = recentOrders
    .filter((o) => o.orderNumber !== order.orderNumber)
    .slice(0, 5);
  const totalCount = Math.max(recentOrders.length, historyOrders.length + 1);

  return [
    '*ANMOL MOBILE - WHOLESALE ORDER*',
    `Order No: #${order.orderNumber}`,
    `Date: ${placedAt}`,
    `Status: ${order.orderStatus} | Payment: ${order.paymentMethod} (${order.paymentStatus})`,
    '',
    `*Retailer:* ${shopName || order.deliveryAddress.recipientName}${ownerName ? ` (${ownerName})` : ''}`,
    `Mobile: ${mobile || order.deliveryAddress.phone}`,
    `Address: ${order.deliveryAddress.line1}, ${order.deliveryAddress.city}, ${order.deliveryAddress.state} - ${order.deliveryAddress.pincode}`,
    '',
    `*Ordered Items (${order.items.length}):*`,
    ...order.items.map(
      (it, idx) =>
        `${idx + 1}. ${it.name} (${it.sku})\n   ${it.quantity} x Rs.${it.unitPrice.toLocaleString('en-IN')} = Rs.${it.lineSubtotal.toLocaleString('en-IN')}`
    ),
    '',
    `Subtotal: Rs.${order.subtotal.toLocaleString('en-IN')}`,
    `Freight: ${order.shippingFee === 0 ? 'FREE' : `Rs.${order.shippingFee.toLocaleString('en-IN')}`}`,
    `*Grand Total: Rs.${order.totalAmount.toLocaleString('en-IN')}*`,
    ...(order.notes ? [`Notes: ${order.notes}`] : []),
    '',
    historyOrders.length > 0
      ? [
          `*Retailer Order History (Total ${totalCount} orders, Last ${historyOrders.length}):*`,
          ...historyOrders.map(
            (h) =>
              `- #${h.orderNumber} | Rs.${h.totalAmount.toLocaleString('en-IN')} | ${h.paymentMethod} | ${h.orderStatus} (${new Date(h.createdAt).toLocaleDateString('en-IN')})`
          ),
        ].join('\n')
      : `*Retailer Order History:* Total ${totalCount} order`,
  ].join('\n');
}

/**
 * Opens Admin WhatsApp directly from the retailer's phone with the prefilled order history message.
 * Tries native `whatsapp://send` first, then `https://api.whatsapp.com/send`, then `https://wa.me`.
 */
export async function openAdminWhatsappDirect(payload: WhatsappNotificationPayload): Promise<boolean> {
  const digits = (payload.adminNumber || '918487864597').replace(/\D/g, '') || '918487864597';
  const encodedText = payload.messageText ? encodeURIComponent(payload.messageText) : '';
  const waUrl =
    payload.waUrl ||
    `https://wa.me/${digits}${encodedText ? `?text=${encodedText}` : ''}`;
  const apiUrl = `https://api.whatsapp.com/send?phone=${digits}${encodedText ? `&text=${encodedText}` : ''}`;
  const deepLink =
    payload.appDeepLink ||
    `whatsapp://send?phone=${digits}${encodedText ? `&text=${encodedText}` : ''}`;

  if (Platform.OS === 'web') {
    try {
      await Linking.openURL(waUrl);
      return true;
    } catch {
      return false;
    }
  }

  for (const candidate of [deepLink, apiUrl, waUrl]) {
    try {
      await Linking.openURL(candidate);
      return true;
    } catch {
      // try next WhatsApp handler cleanly
    }
  }
  return false;
}
