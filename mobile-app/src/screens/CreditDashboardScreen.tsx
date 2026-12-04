import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
  TouchableOpacity,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { apiRequest } from '../api/client';
import { CreditAccount, CreditTransaction } from '../types';
import { COLORS } from '../theme/colors';

export function CreditDashboardScreen({ navigation }: { navigation: any }) {
  const [account, setAccount] = useState<CreditAccount | null>(null);
  const [transactions, setTransactions] = useState<CreditTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadCredit = useCallback(async () => {
    try {
      const res = await apiRequest<{
        creditAccount: CreditAccount;
        transactions: CreditTransaction[];
      }>('/api/retailer/credit');
      setAccount(res.creditAccount);
      setTransactions(res.transactions);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadCredit();
    }, [loadCredit])
  );

  const utilizationPct =
    account && account.creditLimit > 0
      ? Math.min(100, Math.round((account.usedCredit / account.creditLimit) * 100))
      : 0;

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <LinearGradient colors={[COLORS.navyDark, COLORS.navy]} style={styles.header}>
        <Text style={styles.title}>Udhaar & Credit Ledger</Text>
        <Text style={styles.sub}>Approved credit line with ANMOL MOBILE</Text>
      </LinearGradient>

      {loading && !account ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.orange} />
        </View>
      ) : (
        <ScrollView
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadCredit();
              }}
            />
          }
          contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
        >
          <View style={styles.creditCard}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardLabel}>Udhaar Status</Text>
              <View
                style={[
                  styles.statusBadge,
                  {
                    backgroundColor: account?.isEnabled ? COLORS.successSoft : '#E2E8F0',
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: '800',
                    color: account?.isEnabled ? COLORS.success : COLORS.textMuted,
                  }}
                >
                  {account?.isEnabled ? account.status : 'NOT ENABLED'}
                </Text>
              </View>
            </View>

            <Text style={styles.outstandingLabel}>Outstanding Balance Due</Text>
            <Text style={styles.outstandingVal}>
              ₹{(account?.outstandingBalance ?? 0).toLocaleString('en-IN')}
            </Text>

            <View style={styles.barBg}>
              <View style={[styles.barFill, { width: `${utilizationPct}%` }]} />
            </View>

            <View style={styles.statsGrid}>
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>Credit Limit</Text>
                <Text style={styles.statVal}>
                  ₹{(account?.creditLimit ?? 0).toLocaleString('en-IN')}
                </Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>Used Credit</Text>
                <Text style={styles.statVal}>
                  ₹{(account?.usedCredit ?? 0).toLocaleString('en-IN')}
                </Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>Available</Text>
                <Text style={[styles.statVal, { color: COLORS.success }]}>
                  ₹{(account?.availableCredit ?? 0).toLocaleString('en-IN')}
                </Text>
              </View>
            </View>

            <View style={styles.dueRow}>
              <Ionicons name="calendar-outline" size={16} color={COLORS.orange} />
              <Text style={styles.dueText}>
                Payment Due Date:{' '}
                {account?.dueDate ? new Date(account.dueDate).toLocaleDateString() : 'Not assigned'}
              </Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.receiptsLinkCard}
            onPress={() => navigation.navigate('Payments')}
          >
            <Ionicons name="document-text-outline" size={22} color={COLORS.navy} />
            <Text style={styles.receiptsLinkText}>View Payment History & Receipts</Text>
            <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
          </TouchableOpacity>

          <Text style={styles.sectionTitle}>Credit Ledger Transactions</Text>
          {transactions.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={{ color: COLORS.textMuted }}>No Udhaar transactions recorded yet.</Text>
            </View>
          ) : (
            transactions.map((tx) => {
              const isDebit = tx.type === 'DEBIT';
              return (
                <View key={tx._id} style={styles.txCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.txDesc}>{tx.description}</Text>
                    <Text style={styles.txDate}>
                      {new Date(tx.createdAt).toLocaleString()}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text
                      style={[
                        styles.txAmt,
                        { color: isDebit ? COLORS.danger : COLORS.success },
                      ]}
                    >
                      {isDebit ? '+' : '-'}₹{tx.amount.toLocaleString('en-IN')}
                    </Text>
                    <Text style={styles.txBal}>Bal ₹{tx.balanceAfter.toLocaleString('en-IN')}</Text>
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingTop: 50, paddingBottom: 20, paddingHorizontal: 16 },
  title: { color: COLORS.white, fontSize: 21, fontWeight: '900' },
  sub: { color: 'rgba(255,255,255,0.75)', fontSize: 12, marginTop: 2 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  creditCard: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardLabel: { fontSize: 13, fontWeight: '700', color: COLORS.textMuted },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  outstandingLabel: { fontSize: 12, color: COLORS.textMuted, marginTop: 14 },
  outstandingVal: { fontSize: 30, fontWeight: '900', color: COLORS.orangeDark, marginTop: 2 },
  barBg: {
    height: 8,
    backgroundColor: '#E2E8F0',
    borderRadius: 4,
    marginTop: 12,
    overflow: 'hidden',
  },
  barFill: { height: '100%', backgroundColor: COLORS.orange },
  statsGrid: { flexDirection: 'row', marginTop: 16, gap: 8 },
  statBox: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  statLabel: { fontSize: 11, color: COLORS.textMuted, fontWeight: '600' },
  statVal: { fontSize: 14, fontWeight: '800', color: COLORS.navy, marginTop: 2 },
  dueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
    backgroundColor: COLORS.orangeSoft,
    padding: 10,
    borderRadius: 10,
  },
  dueText: { fontSize: 12, fontWeight: '700', color: COLORS.navy },
  receiptsLinkCard: {
    marginTop: 14,
    backgroundColor: COLORS.white,
    borderRadius: 14,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  receiptsLinkText: { flex: 1, fontSize: 14, fontWeight: '800', color: COLORS.navy },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: COLORS.navy, marginTop: 18, marginBottom: 10 },
  emptyCard: {
    backgroundColor: COLORS.white,
    padding: 18,
    borderRadius: 12,
    alignItems: 'center',
  },
  txCard: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  txDesc: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  txDate: { fontSize: 11, color: COLORS.textMuted, marginTop: 2 },
  txAmt: { fontSize: 15, fontWeight: '900' },
  txBal: { fontSize: 11, color: COLORS.textMuted },
});
