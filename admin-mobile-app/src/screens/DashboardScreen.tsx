import React, { useCallback, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { apiRequest, getMemoryCache, setMemoryCache } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../theme/colors';
import { Order } from '../types';

interface DashboardData {
  kpis: {
    totalRetailers: number;
    pendingRetailers: number;
    approvedRetailers: number;
    totalProducts: number;
    lowStockCount: number;
    totalOrders: number;
    pendingOrders: number;
    totalSales: number;
    totalCollected: number;
    totalOutstandingUdhaar: number;
    activeCreditAccounts: number;
  };
  lowStockProducts: Array<{ _id: string; name: string; sku: string; stock: number }>;
  recentOrders: Order[];
}

export function DashboardScreen({ navigation }: { navigation: any }) {
  const { admin, logout } = useAuth();
  const initialCache = getMemoryCache<DashboardData>('dashboard');
  const [data, setData] = useState<DashboardData | null>(initialCache);
  const [loading, setLoading] = useState(!initialCache);
  const [refreshing, setRefreshing] = useState(false);
  const lastFetchedRef = useRef(0);

  const load = useCallback(async (force = false) => {
    const cached = getMemoryCache<DashboardData>('dashboard');
    if (cached) {
      setData(cached);
      setLoading(false);
    }
    if (!force && cached && Date.now() - lastFetchedRef.current < 15_000) {
      setRefreshing(false);
      return;
    }
    try {
      const res = await apiRequest<DashboardData>('/api/admin/dashboard');
      setData(res);
      setMemoryCache('dashboard', res);
      lastFetchedRef.current = Date.now();
    } catch (err) {
      if (!cached) {
        Alert.alert('Error', err instanceof Error ? err.message : 'Failed to load dashboard');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load(false);
    }, [load])
  );

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <LinearGradient colors={[COLORS.navyDark, COLORS.navy]} style={styles.header}>
        <View>
          <Text style={styles.brand}>ANMOL MOBILE ADMIN</Text>
          <Text style={styles.sub}>{admin?.name} • {admin?.email}</Text>
        </View>
        <TouchableOpacity style={styles.logoutIcon} onPress={logout}>
          <Ionicons name="log-out-outline" size={22} color={COLORS.white} />
        </TouchableOpacity>
      </LinearGradient>

      {loading && !data ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.orange} />
        </View>
      ) : data ? (
        <ScrollView
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load(true);
              }}
            />
          }
          contentContainerStyle={{ padding: 14, paddingBottom: 28 }}
        >
          <View style={styles.kpiRow}>
            <View style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>Wholesale Sales</Text>
              <Text style={styles.kpiVal}>₹{data.kpis.totalSales.toLocaleString('en-IN')}</Text>
              <Text style={styles.kpiFoot}>
                Collected: ₹{data.kpis.totalCollected.toLocaleString('en-IN')}
              </Text>
            </View>
            <View style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>Outstanding Udhaar</Text>
              <Text style={[styles.kpiVal, { color: COLORS.orangeDark }]}>
                ₹{data.kpis.totalOutstandingUdhaar.toLocaleString('en-IN')}
              </Text>
              <Text style={styles.kpiFoot}>
                {data.kpis.activeCreditAccounts} active credit lines
              </Text>
            </View>
          </View>

          <View style={styles.kpiRow}>
            <TouchableOpacity
              style={styles.kpiCard}
              onPress={() => navigation.navigate('Retailers')}
            >
              <Text style={styles.kpiLabel}>Retailers</Text>
              <Text style={styles.kpiVal}>{data.kpis.approvedRetailers} Approved</Text>
              <Text style={[styles.kpiFoot, { color: COLORS.orange, fontWeight: '800' }]}>
                {data.kpis.pendingRetailers} pending approval →
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.kpiCard}
              onPress={() => navigation.navigate('Orders')}
            >
              <Text style={styles.kpiLabel}>Wholesale Orders</Text>
              <Text style={styles.kpiVal}>{data.kpis.totalOrders} Total</Text>
              <Text style={styles.kpiFoot}>{data.kpis.pendingOrders} awaiting dispatch</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.sectionTitle}>Recent Orders</Text>
          {data.recentOrders.length === 0 ? (
            <View style={styles.card}>
              <Text style={{ color: COLORS.textMuted }}>No orders placed yet.</Text>
            </View>
          ) : (
            data.recentOrders.map((o) => {
              const shop = typeof o.retailer === 'object' ? o.retailer.shopName : 'Retailer';
              return (
                <TouchableOpacity
                  key={o._id}
                  style={styles.card}
                  onPress={() => navigation.navigate('Orders')}
                >
                  <View style={styles.rowBetween}>
                    <Text style={{ fontWeight: '800', color: COLORS.navy }}>{o.orderNumber}</Text>
                    <Text style={styles.pill}>{o.orderStatus}</Text>
                  </View>
                  <Text style={{ fontSize: 12, color: COLORS.textMuted, marginTop: 3 }}>
                    {shop} • {o.paymentMethod}
                  </Text>
                  <Text style={{ fontWeight: '800', color: COLORS.orangeDark, marginTop: 4 }}>
                    ₹{o.totalAmount.toLocaleString('en-IN')}
                  </Text>
                </TouchableOpacity>
              );
            })
          )}

          <Text style={styles.sectionTitle}>Low Stock Alerts</Text>
          {data.lowStockProducts.length === 0 ? (
            <View style={styles.card}>
              <Text style={{ color: COLORS.success, fontWeight: '700' }}>
                All active SKUs have healthy stock.
              </Text>
            </View>
          ) : (
            data.lowStockProducts.map((p) => (
              <View key={p._id} style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={{ fontWeight: '700', flex: 1 }}>{p.name}</Text>
                  <Text style={[styles.pill, { backgroundColor: COLORS.dangerSoft, color: COLORS.danger }]}>
                    {p.stock} left
                  </Text>
                </View>
                <Text style={{ fontSize: 11, color: COLORS.textMuted }}>{p.sku}</Text>
              </View>
            ))
          )}
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingTop: 50,
    paddingBottom: 18,
    paddingHorizontal: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  brand: { color: COLORS.white, fontSize: 19, fontWeight: '900', letterSpacing: 0.8 },
  sub: { color: 'rgba(255,255,255,0.75)', fontSize: 11, marginTop: 2 },
  logoutIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  kpiRow: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  kpiCard: {
    flex: 1,
    backgroundColor: COLORS.white,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  kpiLabel: { fontSize: 11, fontWeight: '700', color: COLORS.textMuted },
  kpiVal: { fontSize: 18, fontWeight: '900', color: COLORS.navy, marginTop: 4 },
  kpiFoot: { fontSize: 11, color: COLORS.textMuted, marginTop: 4 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: COLORS.navy, marginTop: 14, marginBottom: 8 },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 13,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pill: {
    backgroundColor: COLORS.infoSoft,
    color: COLORS.info,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    fontSize: 11,
    fontWeight: '800',
  },
});
