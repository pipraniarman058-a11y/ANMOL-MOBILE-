import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Modal,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { apiRequest } from '../api/client';
import { PaymentRecord } from '../types';
import { COLORS } from '../theme/colors';

export function PaymentsScreen() {
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedReceipt, setSelectedReceipt] = useState<PaymentRecord | null>(null);

  useEffect(() => {
    apiRequest<{ payments: PaymentRecord[] }>('/api/retailer/payments')
      .then((res) => setPayments(res.payments))
      .finally(() => setLoading(false));
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.orange} />
        </View>
      ) : payments.length === 0 ? (
        <View style={styles.center}>
          <Ionicons name="receipt-outline" size={56} color={COLORS.textMuted} />
          <Text style={{ fontWeight: '800', fontSize: 16, color: COLORS.navy }}>
            No Payment Receipts Yet
          </Text>
        </View>
      ) : (
        <FlatList
          data={payments}
          keyExtractor={(item) => item._id}
          contentContainerStyle={{ padding: 14, gap: 10 }}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.card}
              onPress={() => setSelectedReceipt(item)}
            >
              <View style={styles.rowBetween}>
                <Text style={styles.rcpNum}>{item.receiptNumber}</Text>
                <Text style={styles.amount}>₹{item.amount.toLocaleString('en-IN')}</Text>
              </View>
              <Text style={styles.meta}>
                {item.method} • {item.type.replace('_', ' ')}
              </Text>
              <View style={[styles.rowBetween, { marginTop: 8 }]}>
                <Text style={styles.date}>{new Date(item.paidAt).toLocaleString()}</Text>
                <Text style={styles.viewBtn}>View Receipt →</Text>
              </View>
            </TouchableOpacity>
          )}
        />
      )}

      <Modal visible={Boolean(selectedReceipt)} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.receiptCard}>
            <View style={styles.receiptHeader}>
              <Text style={styles.sellerTitle}>ANMOL MOBILE</Text>
              <Text style={styles.sellerSub}>OFFICIAL B2B PAYMENT RECEIPT</Text>
            </View>

            {selectedReceipt && (
              <View style={{ gap: 10, padding: 18 }}>
                <View style={styles.rowBetween}>
                  <Text style={styles.rLabel}>Receipt No.</Text>
                  <Text style={styles.rVal}>{selectedReceipt.receiptNumber}</Text>
                </View>
                <View style={styles.rowBetween}>
                  <Text style={styles.rLabel}>Amount Paid</Text>
                  <Text style={[styles.rVal, { color: COLORS.success, fontSize: 18 }]}>
                    ₹{selectedReceipt.amount.toLocaleString('en-IN')}
                  </Text>
                </View>
                <View style={styles.rowBetween}>
                  <Text style={styles.rLabel}>Channel</Text>
                  <Text style={styles.rVal}>{selectedReceipt.method}</Text>
                </View>
                <View style={styles.rowBetween}>
                  <Text style={styles.rLabel}>Payment Type</Text>
                  <Text style={styles.rVal}>{selectedReceipt.type}</Text>
                </View>
                <View style={styles.rowBetween}>
                  <Text style={styles.rLabel}>Status</Text>
                  <Text style={styles.rVal}>{selectedReceipt.status}</Text>
                </View>
                <View style={styles.rowBetween}>
                  <Text style={styles.rLabel}>Date</Text>
                  <Text style={styles.rVal}>
                    {new Date(selectedReceipt.paidAt).toLocaleString()}
                  </Text>
                </View>
                {selectedReceipt.order?.orderNumber && (
                  <View style={styles.rowBetween}>
                    <Text style={styles.rLabel}>Order Ref</Text>
                    <Text style={styles.rVal}>{selectedReceipt.order.orderNumber}</Text>
                  </View>
                )}
                {selectedReceipt.notes && (
                  <Text style={{ fontSize: 12, color: COLORS.textMuted, marginTop: 4 }}>
                    Note: {selectedReceipt.notes}
                  </Text>
                )}

                <TouchableOpacity
                  style={styles.closeBtn}
                  onPress={() => setSelectedReceipt(null)}
                >
                  <Text style={styles.closeBtnText}>Close Receipt</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rcpNum: { fontSize: 14, fontWeight: '800', color: COLORS.navy },
  amount: { fontSize: 17, fontWeight: '900', color: COLORS.success },
  meta: { fontSize: 12, color: COLORS.textMuted, marginTop: 4 },
  date: { fontSize: 11, color: COLORS.textMuted },
  viewBtn: { fontSize: 12, fontWeight: '800', color: COLORS.orange },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(6,19,38,0.65)',
    justifyContent: 'center',
    padding: 20,
  },
  receiptCard: { backgroundColor: COLORS.white, borderRadius: 16, overflow: 'hidden' },
  receiptHeader: { backgroundColor: COLORS.navy, padding: 18, alignItems: 'center' },
  sellerTitle: { color: COLORS.white, fontSize: 19, fontWeight: '900', letterSpacing: 1 },
  sellerSub: { color: COLORS.orange, fontSize: 11, fontWeight: '800', marginTop: 3 },
  rLabel: { fontSize: 13, color: COLORS.textMuted, fontWeight: '600' },
  rVal: { fontSize: 13, color: COLORS.navy, fontWeight: '800' },
  closeBtn: {
    marginTop: 12,
    backgroundColor: COLORS.orange,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  closeBtnText: { color: COLORS.white, fontWeight: '800' },
});
