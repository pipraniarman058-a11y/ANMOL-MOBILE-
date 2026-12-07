import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  TextInput,
  Alert,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { apiRequest } from '../api/client';
import { Product, RetailerScheme } from '../types';
import { COLORS } from '../theme/colors';
import { useCart } from '../context/CartContext';
import { SmartImage } from '../components/SmartImage';

function SchemeProductCard({
  scheme,
  product,
  navigation,
}: {
  scheme: RetailerScheme;
  product: Product;
  navigation: any;
}) {
  const { cart, updateQuantity } = useCart();
  const cartItem = cart.items.find((i) => i.product._id === product._id);
  const inCartQty = cartItem?.quantity || 0;
  const maxStock = Math.max(0, product.stock || 0);

  const [rawQty, setRawQty] = useState<string>(() =>
    String(inCartQty > 0 ? inCartQty : Math.min(Math.max(1, maxStock), 1))
  );
  const [syncing, setSyncing] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (inCartQty > 0) {
      setRawQty(String(inCartQty));
    }
  }, [inCartQty]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const parsed = Number.parseInt(rawQty, 10);
  const selectedQty =
    Number.isFinite(parsed) && parsed >= 1
      ? maxStock > 0
        ? Math.min(parsed, maxStock)
        : parsed
      : 1;

  const lineTotal = selectedQty * (product.wholesalePrice || 0);
  const projectedAchieved = scheme.achievedQty + selectedQty;
  const projectedPct = Math.min(
    100,
    Math.round((projectedAchieved / Math.max(1, scheme.targetQty)) * 100)
  );
  const willComplete = projectedAchieved >= scheme.targetQty;
  const fillRemainingQty =
    scheme.remainingQty > 0 && maxStock > 0 ? Math.min(maxStock, scheme.remainingQty) : 0;

  async function commitQty(nextQty: number, autoOnly = false) {
    if (maxStock <= 0) {
      Alert.alert('Out of Stock', `${product.name} is currently out of stock.`);
      return;
    }
    const clamped = Math.min(maxStock, Math.max(1, Math.floor(nextQty)));
    setRawQty(String(clamped));
    if (autoOnly && inCartQty === 0) return;
    setSyncing(true);
    try {
      await updateQuantity(product._id, clamped);
      if (!autoOnly) {
        Alert.alert(
          'Cart Updated',
          `${clamped} ${product.unit || 'pcs'} of ${product.name} added to cart.`
        );
      }
    } catch (err) {
      if (!autoOnly) {
        Alert.alert('Error', err instanceof Error ? err.message : 'Unable to update cart');
      }
    } finally {
      setSyncing(false);
    }
  }

  function stepQty(delta: number) {
    if (maxStock <= 0) return;
    const next = Math.min(maxStock, Math.max(1, selectedQty + delta));
    setRawQty(String(next));
    if (inCartQty > 0) {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        commitQty(next, true);
      }, 320);
    }
  }

  function handleChangeText(val: string) {
    const cleaned = val.replace(/[^0-9]/g, '');
    setRawQty(cleaned);
    const num = Number.parseInt(cleaned, 10);
    if (inCartQty > 0 && Number.isFinite(num) && num >= 1 && maxStock > 0) {
      const clamped = Math.min(maxStock, num);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        commitQty(clamped, true);
      }, 450);
    }
  }

  return (
    <View style={styles.schemeProdCard}>
      <TouchableOpacity
        style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}
        onPress={() => navigation.navigate('ProductDetail', { productId: product._id })}
      >
        <SmartImage src={product.images?.[0]?.url} widthHint={240} style={styles.prodThumb} />
        <View style={{ flex: 1 }}>
          <View style={styles.rowBetween}>
            <Text style={styles.prodName} numberOfLines={2}>
              {product.name}
            </Text>
            <View style={styles.anyQtyBadge}>
              <Text style={styles.anyQtyText}>Any Qty</Text>
            </View>
          </View>
          <Text style={styles.prodMeta}>
            {product.sku} • {maxStock > 0 ? `${maxStock} ${product.unit || 'pcs'} left` : 'Out of Stock'}
          </Text>
          <Text style={styles.prodPrice}>
            ₹{(product.wholesalePrice || 0).toLocaleString('en-IN')} / {product.unit || 'pc'}
          </Text>
        </View>
      </TouchableOpacity>

      <View style={styles.qtyRow}>
        <View style={styles.stepper}>
          <TouchableOpacity
            disabled={maxStock <= 0 || selectedQty <= 1}
            style={styles.stepBtn}
            onPress={() => stepQty(-1)}
          >
            <Ionicons name="remove" size={16} color={COLORS.navy} />
          </TouchableOpacity>
          <TextInput
            style={styles.qtyInput}
            keyboardType="number-pad"
            editable={maxStock > 0}
            value={rawQty}
            onChangeText={handleChangeText}
            onBlur={() => {
              if (!rawQty || Number.parseInt(rawQty, 10) < 1) {
                setRawQty(String(selectedQty));
              }
            }}
          />
          <TouchableOpacity
            disabled={maxStock <= 0 || selectedQty >= maxStock}
            style={styles.stepBtn}
            onPress={() => stepQty(1)}
          >
            <Ionicons name="add" size={16} color={COLORS.navy} />
          </TouchableOpacity>
        </View>

        <View style={{ alignItems: 'flex-end' }}>
          <Text style={styles.autoTotalLabel}>Auto Total</Text>
          <Text style={styles.autoTotalVal}>₹{lineTotal.toLocaleString('en-IN')}</Text>
        </View>
      </View>

      {maxStock > 0 && (
        <View style={styles.presetRow}>
          {[5, 10].map((inc) => (
            <TouchableOpacity key={inc} style={styles.presetChip} onPress={() => stepQty(inc)}>
              <Text style={styles.presetText}>+{inc}</Text>
            </TouchableOpacity>
          ))}
          {fillRemainingQty > 0 && (
            <TouchableOpacity
              style={[styles.presetChip, { borderColor: COLORS.orange, backgroundColor: '#FFF7ED' }]}
              onPress={() => commitQty(fillRemainingQty, false)}
            >
              <Text style={[styles.presetText, { color: COLORS.orangeDark }]}>
                Auto Fill ({fillRemainingQty})
              </Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      <View style={{ gap: 4 }}>
        <View style={styles.rowBetween}>
          <Text style={[styles.previewText, willComplete && { color: COLORS.success }]}>
            Auto Target Preview: {projectedAchieved} / {scheme.targetQty} ({projectedPct}%)
          </Text>
          {willComplete && (
            <Text style={{ fontSize: 11, fontWeight: '800', color: COLORS.success }}>
              Reward Ready!
            </Text>
          )}
        </View>
        <View style={styles.previewBarBg}>
          <View
            style={[
              styles.previewBarFill,
              {
                width: `${projectedPct}%`,
                backgroundColor: willComplete ? COLORS.success : COLORS.orange,
              },
            ]}
          />
        </View>
      </View>

      <View style={{ flexDirection: 'row', gap: 8 }}>
        <TouchableOpacity
          disabled={maxStock <= 0 || syncing}
          style={[styles.addProdBtn, maxStock <= 0 && { opacity: 0.45 }]}
          onPress={() => commitQty(selectedQty, false)}
        >
          <Ionicons name="cart-outline" size={16} color={COLORS.white} />
          <Text style={styles.addProdBtnText}>
            {syncing
              ? 'Updating...'
              : inCartQty > 0
              ? `Update Cart (${selectedQty})`
              : `Add ${selectedQty} ${product.unit || 'pcs'} to Cart`}
          </Text>
        </TouchableOpacity>
        {inCartQty > 0 && (
          <TouchableOpacity
            style={styles.goCartBtn}
            onPress={() => navigation.navigate('Cart')}
          >
            <Text style={styles.goCartBtnText}>Cart ({inCartQty}) →</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

export function SchemesScreen({ navigation }: { navigation: any }) {
  const { fetchCart } = useCart();
  const [currentSchemes, setCurrentSchemes] = useState<RetailerScheme[]>([]);
  const [schemeHistory, setSchemeHistory] = useState<RetailerScheme[]>([]);
  const [tab, setTab] = useState<'CURRENT' | 'HISTORY'>('CURRENT');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadSchemes = useCallback(async () => {
    try {
      const [res] = await Promise.all([
        apiRequest<{
          currentSchemes: RetailerScheme[];
          schemeHistory: RetailerScheme[];
        }>('/api/catalog/schemes'),
        fetchCart().catch(() => undefined),
      ]);
      setCurrentSchemes(res.currentSchemes);
      setSchemeHistory(res.schemeHistory);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [fetchCart]);

  useFocusEffect(
    useCallback(() => {
      loadSchemes();
    }, [loadSchemes])
  );

  const list = tab === 'CURRENT' ? currentSchemes : schemeHistory;

  return (
    <View style={{ flex: 1, backgroundColor: '#F8FAFC' }}>
      {/* Clean White Header matching MAKPOWER reference */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.navigate('Home')}>
          <Ionicons name="arrow-back" size={22} color={COLORS.navy} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Retailer Schemes</Text>
          <Text style={styles.headerSub}>Explore target rewards</Text>
        </View>
        <TouchableOpacity
          style={styles.searchCircle}
          onPress={() => navigation.navigate('ProductList')}
        >
          <Ionicons name="search" size={19} color={COLORS.navy} />
        </TouchableOpacity>
      </View>

      <View style={styles.segmentWrap}>
        <TouchableOpacity
          style={[styles.segBtn, tab === 'CURRENT' && styles.segBtnActive]}
          onPress={() => setTab('CURRENT')}
        >
          <Text style={[styles.segText, tab === 'CURRENT' && styles.segTextActive]}>
            Active Schemes ({currentSchemes.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.segBtn, tab === 'HISTORY' && styles.segBtnActive]}
          onPress={() => setTab('HISTORY')}
        >
          <Text style={[styles.segText, tab === 'HISTORY' && styles.segTextActive]}>
            Scheme History ({schemeHistory.length})
          </Text>
        </TouchableOpacity>
      </View>

      {loading && list.length === 0 ? (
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
                loadSchemes();
              }}
            />
          }
          contentContainerStyle={{ padding: 14, gap: 16, paddingBottom: 32 }}
        >
          {list.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="gift-outline" size={44} color={COLORS.textMuted} />
              <Text style={styles.emptyTitle}>
                {tab === 'CURRENT' ? 'No Active Schemes Right Now' : 'No Past Scheme History Yet'}
              </Text>
            </View>
          ) : (
            list.map((s) => (
              <View key={s._id} style={{ gap: 10 }}>
                {/* MAKPOWER-style Red/Orange Gradient Scheme Hero Card */}
                <LinearGradient
                  colors={['#B91C1C', '#DC2626', '#FF5722']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.gradientCard}
                >
                  <View style={styles.badgePill}>
                    <Ionicons name="trophy-outline" size={13} color={COLORS.white} />
                    <Text style={styles.badgePillText}>{s.badge || s.statusLabel}</Text>
                  </View>

                  <Text style={styles.schemeTitle}>{s.title}</Text>
                  <Text style={styles.schemeDesc}>{s.description}</Text>

                  <View style={styles.datePill}>
                    <Ionicons name="calendar-outline" size={14} color={COLORS.white} />
                    <Text style={styles.datePillText}>
                      {new Date(s.startDate).toLocaleDateString()} –{' '}
                      {new Date(s.endDate).toLocaleDateString()}
                    </Text>
                  </View>

                  <View style={styles.rewardChipsRow}>
                    <View style={styles.rewardMiniChip}>
                      <Text style={styles.rewardMiniText}>🎁 {s.rewardTitle}</Text>
                    </View>
                  </View>

                  {/* Translucent Inner Progress Card */}
                  <View style={styles.progressBox}>
                    <View style={styles.rowBetween}>
                      <View>
                        <Text style={styles.yourProgressLabel}>YOUR PROGRESS</Text>
                        <Text style={styles.progressBig}>
                          {s.achievedQty}{' '}
                          <Text style={styles.progressTargetSub}>/ {s.targetQty}</Text>
                        </Text>
                      </View>
                      <View style={styles.trophyBox}>
                        <Ionicons name="trophy" size={22} color="#FDE047" />
                      </View>
                    </View>

                    <View style={[styles.rowBetween, { marginTop: 12 }]}>
                      <Text style={styles.trackLabel}>Target Progress</Text>
                      <Text style={styles.trackLabel}>{s.progressPct}%</Text>
                    </View>
                    <View style={styles.trackBg}>
                      <View style={[styles.trackFill, { width: `${s.progressPct}%` }]} />
                    </View>

                    <View style={[styles.rowBetween, { marginTop: 8 }]}>
                      <Text style={styles.remainingText}>{s.remainingQty} qty remaining</Text>
                      <Text style={styles.remainingText}>{s.statusLabel}</Text>
                    </View>
                  </View>
                </LinearGradient>

                {/* Two Stat Cards directly beneath matching MAKPOWER */}
                <View style={styles.statsRow}>
                  <View style={styles.statCard}>
                    <View style={[styles.statIcon, { backgroundColor: '#DBEAFE' }]}>
                      <Ionicons name="radio-button-on" size={18} color={COLORS.info} />
                    </View>
                    <View>
                      <Text style={styles.statLabel}>TOTAL TARGET</Text>
                      <Text style={styles.statVal}>{s.targetQty.toLocaleString('en-IN')}</Text>
                    </View>
                  </View>

                  <View style={styles.statCard}>
                    <View style={[styles.statIcon, { backgroundColor: COLORS.successSoft }]}>
                      <Ionicons name="checkmark-circle" size={18} color={COLORS.success} />
                    </View>
                    <View>
                      <Text style={styles.statLabel}>ACHIEVED</Text>
                      <Text style={styles.statVal}>{s.achievedQty.toLocaleString('en-IN')}</Text>
                    </View>
                  </View>
                </View>

                <View style={styles.rewardDetailCard}>
                  <Text style={styles.rewardDetailTitle}>Reward Details</Text>
                  <Text style={styles.rewardDetailDesc}>{s.rewardDescription}</Text>

                  {tab === 'CURRENT' &&
                    Array.isArray(s.applicableProducts) &&
                    s.applicableProducts.length > 0 && (
                      <View style={{ gap: 10, marginTop: 6 }}>
                        <Text style={{ fontSize: 13, fontWeight: '800', color: COLORS.navy }}>
                          Scheme Products (Select Any Quantity)
                        </Text>
                        {s.applicableProducts.map((prod) => (
                          <SchemeProductCard
                            key={prod._id}
                            scheme={s}
                            product={prod}
                            navigation={navigation}
                          />
                        ))}
                      </View>
                    )}

                  {tab === 'CURRENT' &&
                    (!s.applicableProducts || s.applicableProducts.length === 0) && (
                      <TouchableOpacity
                        style={styles.shopBtn}
                        onPress={() =>
                          navigation.navigate('ProductList', {
                            categorySlug: s.applicableCategory?.slug,
                          })
                        }
                      >
                        <Text style={styles.shopBtnText}>Order Eligible Products →</Text>
                      </TouchableOpacity>
                    )}
                </View>
              </View>
            ))
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    backgroundColor: COLORS.white,
    paddingTop: 48,
    paddingBottom: 14,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  backBtn: { padding: 4 },
  headerTitle: { color: COLORS.text, fontSize: 18, fontWeight: '800' },
  headerSub: { color: COLORS.textMuted, fontSize: 12, marginTop: 1 },
  searchCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentWrap: {
    flexDirection: 'row',
    margin: 14,
    marginBottom: 2,
    backgroundColor: '#E2E8F0',
    borderRadius: 12,
    padding: 4,
  },
  segBtn: { flex: 1, paddingVertical: 8, borderRadius: 9, alignItems: 'center' },
  segBtnActive: { backgroundColor: COLORS.white, elevation: 1 },
  segText: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted },
  segTextActive: { color: COLORS.navy, fontWeight: '800' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyCard: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 32,
    alignItems: 'center',
    gap: 10,
  },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: COLORS.navy },
  gradientCard: {
    borderRadius: 22,
    padding: 20,
    elevation: 4,
  },
  badgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  badgePillText: { color: COLORS.white, fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  schemeTitle: { color: COLORS.white, fontSize: 24, fontWeight: '900', marginTop: 12 },
  schemeDesc: { color: 'rgba(255,255,255,0.88)', fontSize: 13, marginTop: 6, lineHeight: 19 },
  datePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    marginTop: 12,
  },
  datePillText: { color: COLORS.white, fontSize: 12, fontWeight: '700' },
  rewardChipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  rewardMiniChip: {
    backgroundColor: 'rgba(0,0,0,0.18)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  rewardMiniText: { color: COLORS.white, fontSize: 11, fontWeight: '700' },
  progressBox: {
    marginTop: 16,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    borderRadius: 16,
    padding: 16,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
  yourProgressLabel: { color: 'rgba(255,255,255,0.8)', fontSize: 11, fontWeight: '800' },
  progressBig: { color: COLORS.white, fontSize: 28, fontWeight: '900', marginTop: 2 },
  progressTargetSub: { color: 'rgba(255,255,255,0.75)', fontSize: 17, fontWeight: '700' },
  trophyBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackLabel: { color: COLORS.white, fontSize: 12, fontWeight: '700' },
  trackBg: {
    height: 7,
    backgroundColor: 'rgba(0,0,0,0.2)',
    borderRadius: 4,
    marginTop: 6,
    overflow: 'hidden',
  },
  trackFill: { height: '100%', backgroundColor: COLORS.white, borderRadius: 4 },
  remainingText: { color: 'rgba(255,255,255,0.85)', fontSize: 11, fontWeight: '600' },
  statsRow: { flexDirection: 'row', gap: 10 },
  statCard: {
    flex: 1,
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  statIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statLabel: { fontSize: 10, fontWeight: '800', color: COLORS.textMuted },
  statVal: { fontSize: 18, fontWeight: '900', color: COLORS.navy, marginTop: 1 },
  rewardDetailCard: {
    backgroundColor: COLORS.white,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 6,
  },
  rewardDetailTitle: { fontSize: 14, fontWeight: '800', color: COLORS.navy },
  rewardDetailDesc: { fontSize: 12, color: COLORS.textMuted },
  shopBtn: {
    marginTop: 6,
    backgroundColor: COLORS.orange,
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
  },
  shopBtnText: { color: COLORS.white, fontWeight: '800', fontSize: 13 },
  schemeProdCard: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 12,
    gap: 10,
  },
  prodThumb: {
    width: 58,
    height: 58,
    borderRadius: 10,
    backgroundColor: '#E2E8F0',
  },
  prodName: { fontSize: 14, fontWeight: '800', color: COLORS.navy, flex: 1 },
  anyQtyBadge: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  anyQtyText: { fontSize: 10, fontWeight: '800', color: '#047857' },
  prodMeta: { fontSize: 11, color: COLORS.textMuted, marginTop: 2 },
  prodPrice: { fontSize: 14, fontWeight: '900', color: COLORS.navy, marginTop: 2 },
  qtyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderRadius: 10,
    padding: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    overflow: 'hidden',
  },
  stepBtn: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  qtyInput: {
    width: 52,
    height: 32,
    textAlign: 'center',
    fontWeight: '800',
    fontSize: 13,
    color: COLORS.navy,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: '#E2E8F0',
    padding: 0,
  },
  autoTotalLabel: { fontSize: 10, color: COLORS.textMuted, fontWeight: '700' },
  autoTotalVal: { fontSize: 15, fontWeight: '900', color: COLORS.navy },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  presetChip: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  presetText: { fontSize: 11, fontWeight: '700', color: COLORS.navy },
  previewText: { fontSize: 11, fontWeight: '700', color: COLORS.textMuted },
  previewBarBg: {
    height: 5,
    borderRadius: 4,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  previewBarFill: { height: '100%', borderRadius: 4 },
  addProdBtn: {
    flex: 1,
    backgroundColor: COLORS.orange,
    borderRadius: 10,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  addProdBtnText: { color: COLORS.white, fontWeight: '800', fontSize: 12 },
  goCartBtn: {
    backgroundColor: COLORS.navy,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goCartBtnText: { color: COLORS.white, fontWeight: '800', fontSize: 12 },
});
