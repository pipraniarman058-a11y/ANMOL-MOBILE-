import React, { useCallback, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Modal,
  TextInput,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
  Alert,
  Platform,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { apiRequest, getMemoryCache, setMemoryCache } from '../api/client';
import { PaymentRecord, Retailer } from '../types';
import { COLORS } from '../theme/colors';

interface CachedPayments {
  payments: PaymentRecord[];
  retailers: Retailer[];
}

export function PaymentsScreen() {
  const initialCache = getMemoryCache<CachedPayments>('payments_data');
  const [payments, setPayments] = useState<PaymentRecord[]>(initialCache?.payments ?? []);
  const [retailers, setRetailers] = useState<Retailer[]>(initialCache?.retailers ?? []);
  const [loading, setLoading] = useState(!initialCache);
  const [refreshing, setRefreshing] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [retailerId, setRetailerId] = useState(initialCache?.retailers?.[0]?._id ?? '');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<'CASH' | 'UPI' | 'BANK_TRANSFER'>('CASH');
  const [type, setType] = useState<'UDHAAR_REPAYMENT' | 'ORDER_PAYMENT'>('UDHAAR_REPAYMENT');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const retailerIdRef = useRef(retailerId);
  retailerIdRef.current = retailerId;
  const lastFetchedRef = useRef(0);

  const loadAll = useCallback(async (force = false) => {
    const cached = getMemoryCache<CachedPayments>('payments_data');
    if (cached) {
      setPayments(cached.payments);
      setRetailers(cached.retailers);
      setLoading(false);
    }
    if (!force && cached && Date.now() - lastFetchedRef.current < 15_000) {
      setRefreshing(false);
      return;
    }
    try {
      const [payRes, retRes] = await Promise.all([
        apiRequest<{ payments: PaymentRecord[] }>('/api/admin/payments'),
        apiRequest<{ retailers: Retailer[] }>('/api/admin/retailers?status=APPROVED'),
      ]);
      setPayments(payRes.payments);
      setRetailers(retRes.retailers);
      setMemoryCache<CachedPayments>('payments_data', {
        payments: payRes.payments,
        retailers: retRes.retailers,
      });
      lastFetchedRef.current = Date.now();
      if (!retailerIdRef.current && retRes.retailers[0]) {
        setRetailerId(retRes.retailers[0]._id);
      }
    } catch (err) {
      if (!cached) {
        Alert.alert('Error', err instanceof Error ? err.message : 'Failed to load payments');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadAll(false);
    }, [loadAll])
  );

  async function recordPayment() {
    if (!retailerId || !Number(amount) || Number(amount) <= 0) {
      Alert.alert('Invalid Input', 'Select a retailer and enter a positive payment amount.');
      return;
    }
    setSaving(true);
    try {
      const res = await apiRequest<{ payment: PaymentRecord }>('/api/admin/payments/record', {
        method: 'POST',
        body: JSON.stringify({
          retailerId,
          amount: Number(amount),
          method,
          type,
          notes: notes.trim() || undefined,
        }),
      });
      setModalOpen(false);
      setAmount('');
      setNotes('');
      Alert.alert('Receipt Issued', `Payment receipt ${res.payment.receiptNumber} recorded.`);
      await loadAll(true);
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to record payment');
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <View style={styles.header}>
        <View style={styles.rowBetween}>
          <Text style={styles.title}>Payments & Receipts</Text>
          <TouchableOpacity style={styles.addBtn} onPress={() => setModalOpen(true)}>
            <Ionicons name="add" size={18} color={COLORS.white} />
            <Text style={{ color: COLORS.white, fontWeight: '800', fontSize: 12 }}>
              Record Payment
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {loading && payments.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.orange} />
        </View>
      ) : (
        <FlatList
          data={payments}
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
                loadAll(true);
              }}
            />
          }
          contentContainerStyle={{ padding: 14, gap: 10 }}
          ListEmptyComponent={
            <Text style={{ textAlign: 'center', color: COLORS.textMuted, marginTop: 40 }}>
              No payment receipts recorded yet.
            </Text>
          }
          renderItem={({ item }) => {
            const ret = typeof item.retailer === 'object' ? item.retailer : null;
            return (
              <View style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.rcp}>{item.receiptNumber}</Text>
                  <Text style={styles.amount}>₹{item.amount.toLocaleString('en-IN')}</Text>
                </View>
                <Text style={styles.meta}>
                  {ret?.shopName || 'Retailer'} • {item.method} • {item.type}
                </Text>
                <Text style={styles.date}>{new Date(item.paidAt).toLocaleString()}</Text>
              </View>
            );
          }}
        />
      )}

      <Modal visible={modalOpen} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <ScrollView contentContainerStyle={styles.modalCard}>
            <Text style={styles.modalTitle}>Record Payment & Issue Receipt</Text>

            <Text style={styles.label}>Select Approved Retailer</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {retailers.map((r) => (
                <TouchableOpacity
                  key={r._id}
                  style={[styles.chip, retailerId === r._id && styles.chipActive]}
                  onPress={() => setRetailerId(r._id)}
                >
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: '700',
                      color: retailerId === r._id ? COLORS.white : COLORS.text,
                    }}
                  >
                    {r.shopName} (Due ₹{r.creditAccount?.outstandingBalance ?? 0})
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text style={styles.label}>Payment Type</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {(['UDHAAR_REPAYMENT', 'ORDER_PAYMENT'] as const).map((t) => (
                <TouchableOpacity
                  key={t}
                  style={[styles.chip, type === t && styles.chipActive]}
                  onPress={() => setType(t)}
                >
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: '700',
                      color: type === t ? COLORS.white : COLORS.text,
                    }}
                  >
                    {t.replace('_', ' ')}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.label}>Method</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {(['CASH', 'UPI', 'BANK_TRANSFER'] as const).map((m) => (
                <TouchableOpacity
                  key={m}
                  style={[styles.chip, method === m && styles.chipActive]}
                  onPress={() => setMethod(m)}
                >
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: '700',
                      color: method === m ? COLORS.white : COLORS.text,
                    }}
                  >
                    {m}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.label}>Amount (₹)</Text>
            <TextInput
              style={styles.input}
              keyboardType="numeric"
              placeholder="e.g. 2500"
              value={amount}
              onChangeText={setAmount}
            />

            <Text style={styles.label}>Notes / UTR Ref</Text>
            <TextInput
              style={styles.input}
              placeholder="Cash memo or UPI ref"
              value={notes}
              onChangeText={setNotes}
            />

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
              <TouchableOpacity
                style={[styles.mBtn, { backgroundColor: '#E2E8F0' }]}
                onPress={() => setModalOpen(false)}
              >
                <Text style={{ fontWeight: '700' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.mBtn, { backgroundColor: COLORS.orange }]}
                disabled={saving}
                onPress={recordPayment}
              >
                <Text style={{ fontWeight: '800', color: COLORS.white }}>
                  {saving ? 'Issuing...' : 'Issue Receipt'}
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { backgroundColor: COLORS.navy, paddingTop: 48, paddingBottom: 14, paddingHorizontal: 14 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { color: COLORS.white, fontSize: 20, fontWeight: '900' },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.orange,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 9,
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  rcp: { fontSize: 14, fontWeight: '800', color: COLORS.navy },
  amount: { fontSize: 16, fontWeight: '900', color: COLORS.success },
  meta: { fontSize: 12, color: COLORS.textMuted, marginTop: 4 },
  date: { fontSize: 11, color: COLORS.textMuted, marginTop: 2 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(6,19,38,0.6)', justifyContent: 'center', padding: 16 },
  modalCard: { backgroundColor: COLORS.white, borderRadius: 16, padding: 18, gap: 8 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: COLORS.navy },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.navy, marginTop: 4 },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: COLORS.border },
  chipActive: { backgroundColor: COLORS.navy, borderColor: COLORS.navy },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 9, padding: 10, fontSize: 14 },
  mBtn: { flex: 1, padding: 12, borderRadius: 10, alignItems: 'center' },
});
