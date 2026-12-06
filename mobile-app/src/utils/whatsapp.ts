import { Alert, Linking, Platform } from 'react-native';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { API_BASE_URL, getTokens } from '../api/client';
import { Order } from '../types';

export interface WhatsappNotificationPayload {
  adminNumber?: string;
  displayPhone?: string;
  messageText?: string;
  waUrl?: string;
  appDeepLink?: string;
  pdfPath?: string;
  pdfShareUrl?: string;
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
 * Downloads the ANMOL MOBILE branded Order + Order History PDF and launches
 * the phone's Share sheet so the retailer can send the PDF file on Admin WhatsApp.
 */
export async function shareOrderHistoryPdf(params: {
  orderId: string;
  orderNumber: string;
  pdfPath?: string;
}): Promise<boolean> {
  try {
    const { accessToken } = await getTokens();
    const safeOrderNo = params.orderNumber.replace(/[^a-zA-Z0-9_-]/g, '');
    const fileName = `ANMOL-MOBILE-Order-${safeOrderNo}.pdf`;
    const authUrl = `${API_BASE_URL}/api/orders/${params.orderId}/pdf`;
    const sharedUrl = params.pdfPath ? `${API_BASE_URL}${params.pdfPath}` : '';
    const targetUrl = accessToken ? authUrl : sharedUrl || authUrl;
    const headers: Record<string, string> = accessToken
      ? { Authorization: `Bearer ${accessToken}` }
      : {};

    if (Platform.OS === 'web') {
      const res = await fetch(targetUrl, { headers });
      if (!res.ok) throw new Error('Unable to generate ANMOL MOBILE Order PDF');
      const blob = await res.blob();
      const file = typeof File !== 'undefined' ? new File([blob], fileName, { type: 'application/pdf' }) : null;
      const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { canShare?: (data: unknown) => boolean; share?: (data: unknown) => Promise<void> }) : null;
      if (file && nav?.canShare?.({ files: [file] }) && nav.share) {
        await nav.share({
          title: `ANMOL MOBILE Order #${params.orderNumber}`,
          text: `ANMOL MOBILE Order History PDF (#${params.orderNumber}) for Admin WhatsApp (+91-8487864597)`,
          files: [file],
        });
        return true;
      }
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      window.URL.revokeObjectURL(url);
      return true;
    }

    if (!FileSystem.documentDirectory) return false;
    const fileUri = `${FileSystem.documentDirectory}${fileName}`;
    const result = await FileSystem.downloadAsync(targetUrl, fileUri, { headers });
    if (result.status < 200 || result.status >= 300) {
      throw new Error('Could not download ANMOL MOBILE Order PDF');
    }

    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(result.uri, {
        mimeType: 'application/pdf',
        UTI: 'com.adobe.pdf',
        dialogTitle: 'Send ANMOL MOBILE Order PDF on Admin WhatsApp (+91-8487864597)',
      });
      return true;
    }

    Alert.alert('PDF Saved', `ANMOL MOBILE Order PDF saved at ${result.uri}`);
    return true;
  } catch {
    return false;
  }
}

/**
 * Opens Admin WhatsApp directly from the retailer's phone with the prefilled order history message
 * and signed ANMOL MOBILE Order History PDF link.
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
