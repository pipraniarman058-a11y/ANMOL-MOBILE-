import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  Modal,
  Switch,
  RefreshControl,
  ActivityIndicator,
  Alert,
  ScrollView,
  Platform,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { apiRequest, getMemoryCache, setMemoryCache } from '../api/client';
import { Retailer } from '../types';
import { COLORS } from '../theme/colors';

const STATUS_TABS = ['ALL', 'PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED'];

export function RetailersScreen() {
  const initialCache = getMemoryCache<Retailer[]>('retailers_ALL');
  const [retailers, setRetailers] = useState<Retailer[]>(initialCache ?? []);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [loading, setLoading] = useState(!initialCache);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const lastQueryRef = useRef<{ key: string; ts: number }>({ key: '', ts: 0 });

  const [rejectTarget, setRejectTarget] = useState<{ id: string; status: 'REJECTED' | 'SUSPENDED' } | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const [creditRetailer, setCreditRetailer] = useState<Retailer | null>(null);
  const [creditEnabled, setCreditEnabled] = useState(false);
  const [creditLimit, setCreditLimit] = useState('0');
  const [creditDueDate, setCreditDueDate] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 280);
    return () => clearTimeout(timer);
  }, [search]);

  const loadRetailers = useCallback(async (force = false) => {
    const cacheKey = `retailers_${statusFilter}_${debouncedSearch || 'NONE'}`;
    const cached = !debouncedSearch
      ? getMemoryCache<Retailer[]>(`retailers_${statusFilter}`)
      : null;

    if (cached) {
      setRetailers(cached);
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
      const res = await apiRequest<{ retailers: Retailer[] }>(
        `/api/admin/retailers?${qs.toString()}`
      );
      setRetailers(res.retailers);
      if (!debouncedSearch) {
        setMemoryCache(`retailers_${statusFilter}`, res.retailers);
      }
      lastQueryRef.current = { key: cacheKey, ts: Date.now() };
    } catch (err) {
      if (!cached) {
        Alert.alert('Error', err instanceof Error ? err.message : 'Failed to load retailers');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [statusFilter, debouncedSearch]);

  useFocusEffect(
    useCallback(() => {
      loadRetailers(false);
    }, [loadRetailers])
  );

  async function updateStatus(id: string, status: Retailer['status'], rejectionReason?: string) {
    if (busyId) return;
    setBusyId(id);
    try {
      await apiRequest(`/api/admin/retailers/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, rejectionReason }),
      });
      await loadRetailers(true);
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Update failed');
    } finally {
      setBusyId(null);
    }
  }

  function openCredit(r: Retailer) {
    setCreditRetailer(r);
    setCreditEnabled(r.creditAccount?.isEnabled ?? false);
    setCreditLimit(String(r.creditAccount?.creditLimit ?? 0));
    setCreditDueDate(r.creditAccount?.dueDate ? r.creditAccount.dueDate.slice(0, 10) : '');
  }

  async function saveCredit() {
    if (!creditRetailer) return;
    setSaving(true);
    try {
      await apiRequest(`/api/admin/retailers/${creditRetailer._id}/credit`, {
        method: 'PATCH',
        body: JSON.stringify({
          isEnabled: creditEnabled,
          creditLimit: Number(creditLimit) || 0,
          dueDate: creditDueDate.trim() ? new Date(creditDueDate.trim()).toISOString() : null,
        }),
      });
      setCreditRetailer(null);
      await loadRetailers(true);
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to update credit');
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <View style={styles.header}>
        <Text style={styles.title}>Retailers & Approval</Text>
        <TextInput
          style={styles.searchInput}
          placeholder="Search shop, owner, mobile, city..."
          placeholderTextColor="#94A3B8"
          value={search}
          onChangeText={setSearch}
          onSubmitEditing={() => loadRetailers(true)}
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingTop: 10 }}>
          {STATUS_TABS.map((s) => (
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

      {loading && retailers.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.orange} />
        </View>
      ) : (
        <FlatList
          data={retailers}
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
                loadRetailers(true);
              }}
            />
          }
          contentContainerStyle={{ padding: 14, gap: 10 }}
          ListEmptyComponent={
            <Text style={{ textAlign: 'center', color: COLORS.textMuted, marginTop: 40 }}>
              No retailers found.
            </Text>
          }
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.shopName}>{item.shopName}</Text>
                <View
                  style={[
                    styles.badge,
                    {
                      backgroundColor:
                        item.status === 'APPROVED'
                          ? COLORS.successSoft
                          : item.status === 'PENDING'
                          ? COLORS.warningSoft
                          : COLORS.dangerSoft,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 10,
                      fontWeight: '800',
                      color:
                        item.status === 'APPROVED'
                          ? COLORS.success
                          : item.status === 'PENDING'
                          ? COLORS.warning
                          : COLORS.danger,
                    }}
                  >
                    {item.status}
                  </Text>
                </View>
              </View>

              <Text style={styles.meta}>
                {item.ownerName} • +91 {item.mobile}
              </Text>
              <Text style={styles.meta}>
                {item.city}, {item.state}
              </Text>

              {item.creditAccount?.isEnabled && (
                <Text style={styles.creditInfo}>
                  Udhaar Limit: ₹{item.creditAccount.creditLimit.toLocaleString('en-IN')} • Due: ₹
                  {item.creditAccount.outstandingBalance.toLocaleString('en-IN')}
                </Text>
              )}

              <View style={styles.actionsRow}>
                {item.status !== 'APPROVED' && (
                  <TouchableOpacity
                    disabled={busyId === item._id}
                    style={[
                      styles.btn,
                      { backgroundColor: COLORS.orange, opacity: busyId === item._id ? 0.6 : 1 },
                    ]}
                    onPress={() => updateStatus(item._id, 'APPROVED')}
                  >
                    <Text style={styles.btnText}>
                      {busyId === item._id ? 'Updating...' : 'Approve'}
                    </Text>
                  </TouchableOpacity>
                )}
                {item.status === 'PENDING' && (
                  <TouchableOpacity
                    disabled={busyId === item._id}
                    style={[
                      styles.btn,
                      { backgroundColor: COLORS.danger, opacity: busyId === item._id ? 0.6 : 1 },
                    ]}
                    onPress={() => {
                      setRejectTarget({ id: item._id, status: 'REJECTED' });
                      setRejectReason('');
                    }}
                  >
                    <Text style={styles.btnText}>Reject</Text>
                  </TouchableOpacity>
                )}
                {item.status === 'APPROVED' && (
                  <>
                    <TouchableOpacity
                      disabled={busyId === item._id}
                      style={[styles.btn, { backgroundColor: COLORS.navy }]}
                      onPress={() => openCredit(item)}
                    >
                      <Text style={styles.btnText}>Credit / Udhaar</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      disabled={busyId === item._id}
                      style={[
                        styles.btn,
                        { backgroundColor: '#64748B', opacity: busyId === item._id ? 0.6 : 1 },
                      ]}
                      onPress={() => {
                        setRejectTarget({ id: item._id, status: 'SUSPENDED' });
                        setRejectReason('');
                      }}
                    >
                      <Text style={styles.btnText}>Suspend</Text>
                    </TouchableOpacity>
                  </>
                )}
              </View>
            </View>
          )}
        />
      )}

      {/* Reject/Suspend Reason Modal */}
      <Modal visible={Boolean(rejectTarget)} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {rejectTarget?.status === 'REJECTED' ? 'Reject Retailer' : 'Suspend Retailer'}
            </Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Reason (optional)"
              value={rejectReason}
              onChangeText={setRejectReason}
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity
                style={[styles.mBtn, { backgroundColor: '#E2E8F0' }]}
                onPress={() => setRejectTarget(null)}
              >
                <Text style={{ fontWeight: '700' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.mBtn, { backgroundColor: COLORS.danger }]}
                onPress={async () => {
                  if (!rejectTarget) return;
                  await updateStatus(rejectTarget.id, rejectTarget.status, rejectReason || undefined);
                  setRejectTarget(null);
                }}
              >
                <Text style={{ fontWeight: '800', color: COLORS.white }}>Confirm</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Credit / Udhaar Modal */}
      <Modal visible={Boolean(creditRetailer)} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Udhaar Credit Settings</Text>
            <Text style={{ fontSize: 12, color: COLORS.textMuted, marginBottom: 8 }}>
              {creditRetailer?.shopName}
            </Text>

            <View style={styles.rowBetween}>
              <Text style={{ fontWeight: '700', color: COLORS.navy }}>Enable Udhaar Checkout</Text>
              <Switch value={creditEnabled} onValueChange={setCreditEnabled} />
            </View>

            <Text style={styles.inputLabel}>Credit Limit (₹)</Text>
            <TextInput
              style={styles.modalInput}
              keyboardType="numeric"
              value={creditLimit}
              onChangeText={setCreditLimit}
            />

            <Text style={styles.inputLabel}>Due Date (YYYY-MM-DD, optional)</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="2026-12-31"
              value={creditDueDate}
              onChangeText={setCreditDueDate}
            />

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
              <TouchableOpacity
                style={[styles.mBtn, { backgroundColor: '#E2E8F0' }]}
                onPress={() => setCreditRetailer(null)}
              >
                <Text style={{ fontWeight: '700' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.mBtn, { backgroundColor: COLORS.orange }]}
                disabled={saving}
                onPress={saveCredit}
              >
                <Text style={{ fontWeight: '800', color: COLORS.white }}>
                  {saving ? 'Saving...' : 'Save Credit'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { backgroundColor: COLORS.navy, paddingTop: 48, paddingBottom: 12, paddingHorizontal: 14 },
  title: { color: COLORS.white, fontSize: 20, fontWeight: '900', marginBottom: 10 },
  searchInput: {
    backgroundColor: COLORS.white,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
  },
  tab: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  tabActive: { backgroundColor: COLORS.orange },
  tabText: { color: 'rgba(255,255,255,0.85)', fontSize: 11, fontWeight: '800' },
  tabTextActive: { color: COLORS.white },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  shopName: { fontSize: 16, fontWeight: '800', color: COLORS.navy, flex: 1 },
  badge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  meta: { fontSize: 12, color: COLORS.textMuted, marginTop: 3 },
  creditInfo: { fontSize: 12, fontWeight: '700', color: COLORS.orangeDark, marginTop: 6 },
  actionsRow: { flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap' },
  btn: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: 9 },
  btnText: { color: COLORS.white, fontWeight: '800', fontSize: 12 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(6,19,38,0.6)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: { backgroundColor: COLORS.white, borderRadius: 16, padding: 18, gap: 10 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: COLORS.navy },
  inputLabel: { fontSize: 12, fontWeight: '700', color: COLORS.navy },
  modalInput: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 10,
    fontSize: 14,
  },
  mBtn: { flex: 1, padding: 12, borderRadius: 10, alignItems: 'center' },
});
