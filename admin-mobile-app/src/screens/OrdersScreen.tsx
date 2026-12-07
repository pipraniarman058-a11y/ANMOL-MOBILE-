import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  Modal,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { apiRequest, getMemoryCache, setMemoryCache } from '../api/client';
import { Order } from '../types';
import { COLORS } from '../theme/colors';

const STATUS_LIST: Array<Order['orderStatus']> = [
  'PENDING',
  'CONFIRMED',
  'PACKED',
  'SHIPPED',
  'DELIVERED',
  'CANCELLED',
];

export function OrdersScreen() {
  const initialCache = getMemoryCache<Order[]>('orders_ALL');
  const [orders, setOrders] = useState<Order[]>(initialCache ?? []);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [loading, setLoading] = useState(!initialCache);
  const [refreshing, setRefreshing] = useState(false);
  const [updating, setUpdating] = useState(false);
  const lastQueryRef = useRef<{ key: string; ts: number }>({ key: '', ts: 0 });
  const [selected, setSelected] = useState<Order | null>(null);
  const [note, setNote] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 280);
    return () => clearTimeout(timer);
  }, [search]);

  const loadOrders = useCallback(async (force = false) => {
    const cacheKey = `orders_${statusFilter}_${debouncedSearch || 'NONE'}`;
    const cached = !debouncedSearch
      ? getMemoryCache<Order[]>(`orders_${statusFilter}`)
      : null;

    if (cached) {
      setOrders(cached);
      setLoading(false);
    }

    if (
      !force &&
      lastQueryRef.current.key === cacheKey &&
      Date.now() - lastQueryRef.current.ts < 15_000
    ) {
      setLoading(false);
      setRefreshing(false);
      return;
    }

    try {
      const qs = new URLSearchParams();
      if (statusFilter !== 'ALL') qs.set('status', statusFilter);
      if (debouncedSearch) qs.set('search', debouncedSearch);
      const res = await apiRequest<{ orders: Order[] }>(`/api/admin/orders?${qs.toString()}`);
      setOrders(res.orders);
      if (!debouncedSearch) {
        setMemoryCache(`orders_${statusFilter}`, res.orders);
      }
      lastQueryRef.current = { key: cacheKey, ts: Date.now() };
    } catch (err) {
      if (!cached) {
        Alert.alert('Error', err instanceof Error ? err.message : 'Failed to load orders');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [statusFilter, debouncedSearch]);

  useFocusEffect(
    useCallback(() => {
      loadOrders(false);
    }, [loadOrders])
  );

  async function changeStatus(orderId: string, status: Order['orderStatus']) {
    if (updating) return;
    setUpdating(true);
    try {
      await apiRequest(`/api/admin/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, note: note.trim() || undefined }),
      });
      setSelected(null);
      setNote('');
      await loadOrders(true);
    } catch (err) {
      Alert.alert('Transition Error', err instanceof Error ? err.message : 'Cannot update status');
    } finally {
      setUpdating(false);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <View style={styles.header}>
        <Text style={styles.title}>Wholesale Orders</Text>
        <TextInput
          style={styles.searchInput}
          placeholder="Search order # (e.g. ANM-2026...)"
          placeholderTextColor="#94A3B8"
          value={search}
          onChangeText={setSearch}
          onSubmitEditing={() => loadOrders(true)}
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingTop: 10 }}>
          {['ALL', ...STATUS_LIST].map((s) => (
            <TouchableOpacity
              key={s}
              style={[styles.tab, statusFilter === s && styles.tabActive]}
              onPress={() => setStatusFilter(s)}
            >
              <Text style={[styles.tabText, statusFilter === s && styles.tabTextActive]}>{s}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {loading && orders.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.orange} />
        </View>
      ) : (
        <FlatList
          data={orders}
          keyExtractor={(item) => item._id}
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={7}
          removeClippedSubviews={Platform.OS === 'android'}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadOrders(true);
              }}
            />
          }
          contentContainerStyle={{ padding: 14, gap: 10 }}
          ListEmptyComponent={
            <Text style={{ textAlign: 'center', color: COLORS.textMuted, marginTop: 40 }}>
              No orders found.
            </Text>
          }
          renderItem={({ item }) => {
            const ret = typeof item.retailer === 'object' ? item.retailer : null;
            return (
              <TouchableOpacity
                style={styles.card}
                onPress={() => {
                  setSelected(item);
                  setNote('');
                }}
              >
                <View style={styles.rowBetween}>
                  <Text style={styles.orderNum}>{item.orderNumber}</Text>
                  <Text style={styles.statusPill}>{item.orderStatus}</Text>
                </View>
                <Text style={styles.meta}>
                  {ret?.shopName || 'Retailer'} • {ret?.mobile}
                </Text>
                <View style={[styles.rowBetween, { marginTop: 8 }]}>
                  <Text style={styles.amount}>
                    ₹{item.totalAmount.toLocaleString('en-IN')} ({item.paymentMethod} •{' '}
                    {item.paymentStatus})
                  </Text>
                  <Text style={{ color: COLORS.orange, fontWeight: '800', fontSize: 12 }}>
                    Update →
                  </Text>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}

      <Modal visible={Boolean(selected)} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <ScrollView contentContainerStyle={styles.modalCard}>
            <Text style={styles.modalTitle}>Order {selected?.orderNumber}</Text>
            {selected && (
              <>
                <Text style={styles.meta}>
                  Delivery: {selected.deliveryAddress.recipientName} ({selected.deliveryAddress.phone}) —{' '}
                  {selected.deliveryAddress.line1}, {selected.deliveryAddress.city} -{' '}
                  {selected.deliveryAddress.pincode}
                </Text>

                <View style={styles.itemsBox}>
                  {selected.items.map((it, idx) => (
                    <View key={idx} style={styles.rowBetween}>
                      <Text style={{ fontSize: 12, flex: 1 }}>
                        {it.name} × {it.quantity}
                      </Text>
                      <Text style={{ fontSize: 12, fontWeight: '800' }}>
                        ₹{it.lineTotal.toLocaleString('en-IN')}
                      </Text>
                    </View>
                  ))}
                </View>

                <TextInput
                  style={styles.noteInput}
                  placeholder="Optional order status note"
                  value={note}
                  onChangeText={setNote}
                />

                <Text style={{ fontWeight: '800', color: COLORS.navy, fontSize: 13 }}>
                  Update Order Status
                </Text>
                <View style={styles.statusGrid}>
                  {STATUS_LIST.map((st) => (
                    <TouchableOpacity
                      key={st}
                      disabled={updating || selected.orderStatus === st}
                      style={[
                        styles.stBtn,
                        {
                          backgroundColor:
                            st === 'CANCELLED' ? COLORS.danger : COLORS.navy,
                          opacity: updating || selected.orderStatus === st ? 0.4 : 1,
                        },
                      ]}
                      onPress={() => changeStatus(selected._id, st)}
                    >
                      <Text style={{ color: COLORS.white, fontWeight: '800', fontSize: 11 }}>
                        {st}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <TouchableOpacity
                  style={{
                    backgroundColor: '#16A34A',
                    borderRadius: 10,
                    paddingVertical: 12,
                    alignItems: 'center',
                    marginTop: 10,
                  }}
                  onPress={() => {
                    const text = [
                      '*ANMOL MOBILE - ORDER RECORD*',
                      `Order: #${selected.orderNumber} (${selected.orderStatus})`,
                      `Retailer: ${typeof selected.retailer === 'object' ? `${selected.retailer.shopName} (${selected.retailer.mobile})` : selected.deliveryAddress.recipientName}`,
                      `Payment: ${selected.paymentMethod} (${selected.paymentStatus})`,
                      ...selected.items.map(
                        (it, idx) => `${idx + 1}. ${it.name} (${it.sku}) x ${it.quantity} = Rs.${it.lineTotal}`
                      ),
                      `Grand Total: Rs.${selected.totalAmount.toLocaleString('en-IN')}`,
                    ].join('\n');
                    Linking.openURL(`https://wa.me/918487864597?text=${encodeURIComponent(text)}`).catch(() => undefined);
                  }}
                >
                  <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 13 }}>
                    Send Order to Admin WhatsApp (8487864597)
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.closeBtn}
                  onPress={() => setSelected(null)}
                >
                  <Text style={{ fontWeight: '700' }}>Close</Text>
                </TouchableOpacity>
              </>
            )}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { backgroundColor: COLORS.navy, paddingTop: 48, paddingBottom: 12, paddingHorizontal: 14 },
  title: { color: COLORS.white, fontSize: 20, fontWeight: '900', marginBottom: 10 },
  searchInput: { backgroundColor: COLORS.white, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9 },
  tab: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.14)' },
  tabActive: { backgroundColor: COLORS.orange },
  tabText: { color: 'rgba(255,255,255,0.85)', fontSize: 11, fontWeight: '800' },
  tabTextActive: { color: COLORS.white },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: COLORS.white, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: COLORS.border },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderNum: { fontSize: 15, fontWeight: '800', color: COLORS.navy },
  statusPill: {
    backgroundColor: COLORS.infoSoft,
    color: COLORS.info,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    fontSize: 10,
    fontWeight: '800',
  },
  meta: { fontSize: 12, color: COLORS.textMuted, marginTop: 4 },
  amount: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(6,19,38,0.6)', justifyContent: 'center', padding: 16 },
  modalCard: { backgroundColor: COLORS.white, borderRadius: 16, padding: 18, gap: 10 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: COLORS.navy },
  itemsBox: { backgroundColor: '#F8FAFC', borderRadius: 10, padding: 10, gap: 6 },
  noteInput: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, padding: 10, fontSize: 13 },
  statusGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 },
  closeBtn: { backgroundColor: '#E2E8F0', borderRadius: 10, padding: 12, alignItems: 'center', marginTop: 4 },
});
