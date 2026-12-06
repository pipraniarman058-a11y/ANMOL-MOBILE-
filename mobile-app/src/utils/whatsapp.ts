import { Linking, Platform } from 'react-native';

export interface WhatsappNotificationPayload {
  adminNumber?: string;
  displayPhone?: string;
  messageText?: string;
  waUrl?: string;
  appDeepLink?: string;
  dispatchedViaApi?: boolean;
}

/**
 * Opens Admin WhatsApp directly with the prefilled order history message.
 * On native Android/iOS it tries the `whatsapp://send` app URI first to skip
 * the intermediate browser landing page, falling back cleanly to `https://wa.me`.
 */
export async function openAdminWhatsappDirect(payload: WhatsappNotificationPayload): Promise<boolean> {
  const digits = (payload.adminNumber || '918487864597').replace(/\D/g, '') || '918487864597';
  const encodedText = payload.messageText ? encodeURIComponent(payload.messageText) : '';
  const waUrl =
    payload.waUrl ||
    `https://wa.me/${digits}${encodedText ? `?text=${encodedText}` : ''}`;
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

  try {
    await Linking.openURL(deepLink);
    return true;
  } catch {
    try {
      await Linking.openURL(waUrl);
      return true;
    } catch {
      return false;
    }
  }
}
