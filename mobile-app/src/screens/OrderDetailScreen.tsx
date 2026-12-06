import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  TouchableOpacity,
  RefreshControl,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import {
  openAdminWhatsappDirect,
  shareOrderHistoryPdf,
  WhatsappNotificationPayload,
} from '../utils/whatsapp';
import { Order } from '../types';
import { COLORS } from '../theme/colors';

export function OrderDetailScreen({ route, navigation }: { route: any; navigation: any }) {
  const { support, retailer } = useAuth();
  const { orderId, justPlaced, whatsappNotification } = route.params as {
    orderId: string;
    justPlaced?: boolean;
    whatsappNotification?: WhatsappNotificationPayload;
  };
  const [order, setOrder] = useState<Order | null>(null);
  const [waInfo, setWaInfo] = useState<WhatsappNotificationPayload | null>(whatsappNotification || null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [sharingPdf, setSharingPdf] = useState(false);

  const loadOrder = useCallback(async () => {
    try {
      const res = await apiRequest<{ order: Order; whatsappNotification?: WhatsappNotificationPayload }>(
        `/api/orders/${orderId}`
      );
      setOrder(res.order);
      if (res.whatsappNotification) {
        setWaInfo(res.whatsappNotification);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [orderId]);

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  if (loading && !order) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.orange} />
      </View>
    );
  }

  if (!order) {
    return (
      <View style={styles.center}>
        <Text style={{ fontWeight: '700', color: COLORS.navy }}>Order not found.</Text>
      </View>
    );
  }

  const displayTotal = order.totalAmount;
  const adminWaDigits = (support?.whatsapp || '918487864597').replace(/\D/g, '');
  const adminWaLabel = waInfo?.displayPhone || support?.whatsapp || '+91-8487864597';
  const fallbackMessage = [
    '*ANMOL MOBILE - WHOLESALE ORDER*',
    `Order No: #${order.orderNumber}`,
    `Status: ${order.orderStatus} | Payment: ${order.paymentMethod} (${order.paymentStatus})`,
    `Retailer: ${retailer?.shopName || order.deliveryAddress.recipientName} (${retailer?.mobile || order.deliveryAddress.phone})`,
    `Address: ${order.deliveryAddress.line1}, ${order.deliveryAddress.city}, ${order.deliveryAddress.state} - ${order.deliveryAddress.pincode}`,
    `Items (${order.items.length}):`,
    ...order.items.map(
      (it, idx) => `${idx + 1}. ${it.name} (${it.sku}) - ${it.quantity} x Rs.${it.unitPrice} = Rs.${it.lineSubtotal}`
    ),
    `Grand Total: Rs.${order.totalAmount.toLocaleString('en-IN')}`,
  ].join('\n');

  async function handleSharePdf() {
    if (!order || sharingPdf) return;
    setSharingPdf(true);
    try {
      const ok = await shareOrderHistoryPdf({
        orderId: order._id,
        orderNumber: order.orderNumber,
        pdfPath: waInfo?.pdfPath,
      });
      if (!ok) {
        Alert.alert('PDF Error', 'Could not prepare ANMOL MOBILE Order History PDF.');
      }
    } finally {
      setSharingPdf(false);
    }
  }

  async function openAdminWhatsapp() {
    const opened = await openAdminWhatsappDirect({
      adminNumber: waInfo?.adminNumber || adminWaDigits,
      displayPhone: adminWaLabel,
      messageText: waInfo?.messageText || fallbackMessage,
      waUrl: waInfo?.waUrl,
      appDeepLink: waInfo?.appDeepLink,
    });
    if (!opened) {
      Alert.alert('WhatsApp Unavailable', `Please open WhatsApp and send order to ${adminWaLabel}.`);
    }
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: COLORS.bg }}
      contentContainerStyle={{ padding: 14, paddingBottom: 40, gap: 12 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            loadOrder();
          }}
        />
      }
    >
      {justPlaced && (
        <View style={styles.successBanner}>
          <Ionicons name="checkmark-circle" size={26} color={COLORS.success} />
          <View style={{ flex: 1 }}>
            <Text style={styles.successTitle}>Wholesale Order Placed Successfully</Text>
            <Text style={styles.successSub}>
              Order {order.orderNumber} is confirmed with ANMOL MOBILE.
            </Text>
          </View>
        </View>
      )}

      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <View>
            <Text style={styles.label}>Order Number</Text>
            <Text style={styles.orderNum}>{order.orderNumber}</Text>
          </View>
          <View style={styles.statusPill}>
            <Text style={styles.statusPillText}>{order.orderStatus}</Text>
          </View>
        </View>
        <Text style={styles.dateText}>
          Placed on {new Date(order.createdAt).toLocaleString()}
        </Text>
        <View style={styles.paymentRow}>
          <Text style={styles.payMeta}>Method: {order.paymentMethod}</Text>
          <Text style={styles.payMeta}>Payment: {order.paymentStatus}</Text>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Items ({order.items.length})</Text>
        {order.items.map((item, idx) => (
          <View key={idx} style={styles.itemRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.itemName}>{item.name}</Text>
              <Text style={styles.itemMeta}>
                {item.quantity} × ₹{item.unitPrice}
              </Text>
            </View>
            <Text style={styles.itemTotal}>
              ₹{item.lineSubtotal.toLocaleString('en-IN')}
            </Text>
          </View>
        ))}

        <View style={styles.totalsBox}>
          <View style={styles.rowBetween}>
            <Text style={styles.totalLabel}>Items Subtotal</Text>
            <Text style={styles.totalVal}>₹{order.subtotal.toLocaleString('en-IN')}</Text>
          </View>
          <View style={styles.rowBetween}>
            <Text style={styles.totalLabel}>Shipping</Text>
            <Text style={styles.totalVal}>
              {order.shippingFee === 0 ? 'FREE' : `₹${order.shippingFee}`}
            </Text>
          </View>
          <View
            style={[
              styles.rowBetween,
              { marginTop: 6, paddingTop: 8, borderTopWidth: 1, borderTopColor: COLORS.border },
            ]}
          >
            <Text style={{ fontWeight: '800', color: COLORS.navy, fontSize: 15 }}>Grand Total</Text>
            <Text style={{ fontWeight: '900', color: COLORS.orangeDark, fontSize: 18 }}>
              ₹{displayTotal.toLocaleString('en-IN')}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Delivery Address</Text>
        <Text style={{ fontWeight: '700', color: COLORS.text, marginTop: 4 }}>
          {order.deliveryAddress.recipientName} • {order.deliveryAddress.phone}
        </Text>
        <Text style={{ color: COLORS.textMuted, marginTop: 4 }}>
          {order.deliveryAddress.line1}, {order.deliveryAddress.city}, {order.deliveryAddress.state} -{' '}
          {order.deliveryAddress.pincode}
        </Text>
      </View>

      <TouchableOpacity style={styles.waBtn} onPress={handleSharePdf} disabled={sharingPdf}>
        <Ionicons name="document-text" size={20} color={COLORS.white} />
        <Text style={styles.waBtnText}>
          {sharingPdf
            ? 'Preparing ANMOL MOBILE Order PDF...'
            : `Share ANMOL MOBILE Order History PDF to WhatsApp`}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.waSecondaryBtn} onPress={openAdminWhatsapp}>
        <Ionicons name="logo-whatsapp" size={19} color="#16A34A" />
        <Text style={styles.waSecondaryText}>
          Open Admin WhatsApp ({adminWaLabel}) with PDF Link
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.homeBtn}
        onPress={() => navigation.navigate('MainTabs', { screen: 'Home' })}
      >
        <Text style={styles.homeBtnText}>Continue Wholesale Shopping</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.successSoft,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#86EFAC',
  },
  successTitle: { fontSize: 14, fontWeight: '800', color: COLORS.success },
  successSub: { fontSize: 12, color: '#166534', marginTop: 2 },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { fontSize: 11, color: COLORS.textMuted, fontWeight: '700' },
  orderNum: { fontSize: 18, fontWeight: '900', color: COLORS.navy, marginTop: 2 },
  statusPill: {
    backgroundColor: COLORS.orangeSoft,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  statusPillText: { fontSize: 11, fontWeight: '900', color: COLORS.orangeDark },
  dateText: { fontSize: 12, color: COLORS.textMuted, marginTop: 6 },
  paymentRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  payMeta: { fontSize: 12, fontWeight: '700', color: COLORS.navy },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: COLORS.navy },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  itemName: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  itemMeta: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  itemTotal: { fontSize: 13, fontWeight: '800', color: COLORS.navy },
  totalsBox: { marginTop: 12, gap: 6 },
  totalLabel: { fontSize: 13, color: COLORS.textMuted },
  totalVal: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  waBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#16A34A',
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 14,
  },
  waBtnText: { color: COLORS.white, fontWeight: '800', fontSize: 13.5, flexShrink: 1 },
  waSecondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#F0FDF4',
    borderWidth: 1.5,
    borderColor: '#16A34A',
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  waSecondaryText: { color: '#15803D', fontWeight: '800', fontSize: 13, flexShrink: 1 },
  homeBtn: {
    backgroundColor: COLORS.navy,
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
  },
  homeBtnText: { color: COLORS.white, fontWeight: '800', fontSize: 14 },
});
