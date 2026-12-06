import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import {
  buildOrderHistoryWhatsappMessage,
  openAdminWhatsappDirect,
  shareOrderHistoryPdf,
} from '../utils/whatsapp';
import { Order } from '../types';
import { COLORS } from '../theme/colors';

export function OrdersScreen({ navigation }: { navigation: any }) {
  const { retailer, support } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadOrders = useCallback(async () => {
    try {
      const res = await apiRequest<{ orders: Order[] }>('/api/orders');
      setOrders(res.orders);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadOrders();
    }, [loadOrders])
  );

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <View style={styles.header}>
        <Text style={styles.title}>Order History</Text>
        <Text style={styles.sub}>Tap any wholesale order to view items & status</Text>
      </View>

      {loading && orders.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.orange} />
        </View>
      ) : orders.length === 0 ? (
        <View style={styles.center}>
          <Ionicons name="receipt-outline" size={56} color={COLORS.textMuted} />
          <Text style={{ fontWeight: '800', fontSize: 16, color: COLORS.navy }}>
            No Orders Placed Yet
          </Text>
        </View>
      ) : (
        <FlatList
          data={orders}
          keyExtractor={(item) => item._id}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadOrders();
              }}
            />
          }
          contentContainerStyle={{ padding: 14, gap: 10 }}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.card}
              onPress={() => navigation.navigate('OrderDetail', { orderId: item._id })}
            >
              <View style={styles.rowBetween}>
                <Text style={styles.orderNum}>{item.orderNumber}</Text>
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{item.orderStatus}</Text>
                </View>
              </View>
              <Text style={styles.meta}>
                {new Date(item.createdAt).toLocaleDateString()} • {item.items.length} SKUs •{' '}
                {item.paymentMethod}
              </Text>
              <View style={[styles.rowBetween, { marginTop: 10 }]}>
                <Text style={styles.amount}>₹{item.totalAmount.toLocaleString('en-IN')}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <TouchableOpacity
                    style={styles.waPillBtn}
                    onPress={async () => {
                      const shared = await shareOrderHistoryPdf({
                        orderId: item._id,
                        orderNumber: item.orderNumber,
                      });
                      if (!shared) {
                        const messageText = buildOrderHistoryWhatsappMessage({
                          order: item,
                          recentOrders: orders,
                          shopName: retailer?.shopName,
                          ownerName: retailer?.ownerName,
                          mobile: retailer?.mobile,
                        });
                        void openAdminWhatsappDirect({
                          adminNumber: (support?.whatsapp || '918487864597').replace(/\D/g, ''),
                          messageText,
                        });
                      }
                    }}
                  >
                    <Ionicons name="document-text-outline" size={14} color={COLORS.white} />
                    <Text style={styles.waPillText}>Share PDF</Text>
                  </TouchableOpacity>
                  <Text style={styles.trackLink}>Details →</Text>
                </View>
              </View>
            </TouchableOpacity>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    backgroundColor: COLORS.navy,
    paddingTop: 50,
    paddingBottom: 16,
    paddingHorizontal: 16,
  },
  title: { color: COLORS.white, fontSize: 21, fontWeight: '900' },
  sub: { color: 'rgba(255,255,255,0.75)', fontSize: 12, marginTop: 2 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderNum: { fontSize: 15, fontWeight: '800', color: COLORS.navy },
  badge: {
    backgroundColor: COLORS.orangeSoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgeText: { color: COLORS.orangeDark, fontSize: 11, fontWeight: '800' },
  meta: { fontSize: 12, color: COLORS.textMuted, marginTop: 4 },
  amount: { fontSize: 17, fontWeight: '900', color: COLORS.text },
  waPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#16A34A',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  waPillText: { color: COLORS.white, fontSize: 11.5, fontWeight: '800' },
  trackLink: { fontSize: 12, fontWeight: '800', color: COLORS.orange },
});
