import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { apiRequest } from '../api/client';
import { Order } from '../types';
import { COLORS } from '../theme/colors';

const STAGES = ['PENDING', 'CONFIRMED', 'PACKED', 'SHIPPED', 'DELIVERED'] as const;

export function OrderTrackingScreen({ route, navigation }: { route: any; navigation: any }) {
  const { orderId, justPlaced } = route.params;
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);

  async function loadOrder() {
    try {
      const res = await apiRequest<{ order: Order }>(`/api/orders/${orderId}`);
      setOrder(res.order);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadOrder();
  }, [orderId]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.orange} />
      </View>
    );
  }

  if (!order) {
    return (
      <View style={styles.center}>
        <Text>Order not found.</Text>
      </View>
    );
  }

  const currentStageIdx = STAGES.indexOf(order.orderStatus as (typeof STAGES)[number]);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: COLORS.bg }}
      contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={loadOrder} />}
    >
      {justPlaced && (
        <View style={styles.confirmBanner}>
          <Ionicons name="checkmark-circle" size={34} color={COLORS.success} />
          <View style={{ flex: 1 }}>
            <Text style={styles.confirmTitle}>Wholesale Order Placed!</Text>
            <Text style={styles.confirmSub}>
              Order {order.orderNumber} has been received by ANMOL MOBILE.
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

      {/* Live Tracking Stepper */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Order Tracking</Text>
        {order.orderStatus === 'CANCELLED' ? (
          <View style={styles.cancelledBox}>
            <Ionicons name="close-circle" size={22} color={COLORS.danger} />
            <Text style={{ color: COLORS.danger, fontWeight: '700', flex: 1 }}>
              Order Cancelled: {order.cancelledReason || 'Cancelled by admin'}
            </Text>
          </View>
        ) : (
          <View style={{ gap: 14, marginTop: 8 }}>
            {STAGES.map((stage, idx) => {
              const reached = idx <= currentStageIdx;
              const historyEntry = order.statusHistory.find((h) => h.status === stage);
              return (
                <View key={stage} style={styles.stageRow}>
                  <View
                    style={[
                      styles.dot,
                      { backgroundColor: reached ? COLORS.orange : '#CBD5E1' },
                    ]}
                  >
                    {reached && <Ionicons name="checkmark" size={12} color={COLORS.white} />}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[
                        styles.stageTitle,
                        { color: reached ? COLORS.navy : COLORS.textMuted },
                      ]}
                    >
                      {stage}
                    </Text>
                    {historyEntry && (
                      <Text style={styles.stageTime}>
                        {new Date(historyEntry.timestamp).toLocaleString()}
                        {historyEntry.note ? ` • ${historyEntry.note}` : ''}
                      </Text>
                    )}
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </View>

      {/* Items */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Items ({order.items.length})</Text>
        {order.items.map((item, idx) => (
          <View key={idx} style={styles.itemRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.itemName}>{item.name}</Text>
              <Text style={styles.itemMeta}>
                {item.quantity} × ₹{item.unitPrice} (+{item.gstPercent}% GST)
              </Text>
            </View>
            <Text style={styles.itemTotal}>₹{item.lineTotal.toLocaleString('en-IN')}</Text>
          </View>
        ))}

        <View style={styles.totalsBox}>
          <View style={styles.rowBetween}>
            <Text style={styles.totalLabel}>Subtotal</Text>
            <Text style={styles.totalVal}>₹{order.subtotal.toLocaleString('en-IN')}</Text>
          </View>
          <View style={styles.rowBetween}>
            <Text style={styles.totalLabel}>GST</Text>
            <Text style={styles.totalVal}>₹{order.gstAmount.toLocaleString('en-IN')}</Text>
          </View>
          <View style={styles.rowBetween}>
            <Text style={styles.totalLabel}>Freight</Text>
            <Text style={styles.totalVal}>
              {order.shippingFee === 0 ? 'FREE' : `₹${order.shippingFee}`}
            </Text>
          </View>
          <View style={[styles.rowBetween, { marginTop: 6, paddingTop: 8, borderTopWidth: 1, borderTopColor: COLORS.border }]}>
            <Text style={{ fontWeight: '800', color: COLORS.navy, fontSize: 15 }}>Grand Total</Text>
            <Text style={{ fontWeight: '900', color: COLORS.orangeDark, fontSize: 18 }}>
              ₹{order.totalAmount.toLocaleString('en-IN')}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Delivery Address</Text>
        <Text style={{ fontWeight: '700', color: COLORS.text }}>
          {order.deliveryAddress.recipientName} • {order.deliveryAddress.phone}
        </Text>
        <Text style={{ color: COLORS.textMuted, marginTop: 4 }}>
          {order.deliveryAddress.line1}, {order.deliveryAddress.city}, {order.deliveryAddress.state} -{' '}
          {order.deliveryAddress.pincode}
        </Text>
      </View>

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
  confirmBanner: {
    backgroundColor: COLORS.successSoft,
    borderRadius: 14,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  confirmTitle: { fontSize: 16, fontWeight: '800', color: COLORS.success },
  confirmSub: { fontSize: 12, color: COLORS.text, marginTop: 2 },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { fontSize: 11, color: COLORS.textMuted, fontWeight: '700' },
  orderNum: { fontSize: 18, fontWeight: '900', color: COLORS.navy },
  statusPill: {
    backgroundColor: COLORS.navy,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  statusPillText: { color: COLORS.white, fontSize: 11, fontWeight: '800' },
  dateText: { fontSize: 12, color: COLORS.textMuted, marginTop: 6 },
  paymentRow: { flexDirection: 'row', gap: 16, marginTop: 8 },
  payMeta: { fontSize: 12, fontWeight: '700', color: COLORS.orangeDark },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: COLORS.navy, marginBottom: 10 },
  cancelledBox: {
    backgroundColor: COLORS.dangerSoft,
    padding: 12,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stageRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  dot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  stageTitle: { fontSize: 14, fontWeight: '800' },
  stageTime: { fontSize: 11, color: COLORS.textMuted, marginTop: 2 },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  itemName: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  itemMeta: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  itemTotal: { fontSize: 14, fontWeight: '800', color: COLORS.navy },
  totalsBox: { marginTop: 10, gap: 4 },
  totalLabel: { fontSize: 13, color: COLORS.textMuted },
  totalVal: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  homeBtn: {
    backgroundColor: COLORS.orange,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  homeBtnText: { color: COLORS.white, fontWeight: '800', fontSize: 15 },
});
