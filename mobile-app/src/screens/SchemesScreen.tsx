import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { apiRequest } from '../api/client';
import { RetailerScheme } from '../types';
import { COLORS } from '../theme/colors';

export function SchemesScreen({ navigation }: { navigation: any }) {
  const [currentSchemes, setCurrentSchemes] = useState<RetailerScheme[]>([]);
  const [schemeHistory, setSchemeHistory] = useState<RetailerScheme[]>([]);
  const [tab, setTab] = useState<'CURRENT' | 'HISTORY'>('CURRENT');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadSchemes = useCallback(async () => {
    try {
      const res = await apiRequest<{
        currentSchemes: RetailerScheme[];
        schemeHistory: RetailerScheme[];
      }>('/api/catalog/schemes');
      setCurrentSchemes(res.currentSchemes);
      setSchemeHistory(res.schemeHistory);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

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
                  {tab === 'CURRENT' && (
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
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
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
});
