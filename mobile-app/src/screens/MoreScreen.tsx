import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../theme/colors';

export function MoreScreen({ navigation }: { navigation: any }) {
  const { retailer, support, logout } = useAuth();

  const retailerCode = retailer?._id
    ? `ANM-${retailer._id.slice(-6).toUpperCase()}`
    : 'ANM-RETAILER';

  function handleSupport() {
    Alert.alert(
      'ANMOL MOBILE Support Desk',
      `${support?.hours || 'Mon–Sat, 10 AM – 8 PM IST'}\nPhone: ${support?.phone || '+91-8487864567'}`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Call Support',
          onPress: () => Linking.openURL(`tel:${support?.phone || '+918487864567'}`),
        },
        {
          text: 'WhatsApp',
          onPress: () =>
            Linking.openURL(
              `https://wa.me/${(support?.whatsapp || '918487864567').replace(/\D/g, '')}`
            ),
        },
      ]
    );
  }

  function handleLogout() {
    Alert.alert('Logout', 'Are you sure you want to sign out of ANMOL MOBILE?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Logout', style: 'destructive', onPress: logout },
    ]);
  }

  const primaryTiles: Array<{
    label: string;
    icon: keyof typeof Ionicons.glyphMap;
    bg: string;
    color: string;
    onPress: () => void;
  }> = [
    {
      label: 'Dashboard',
      icon: 'home',
      bg: '#FFF1EC',
      color: COLORS.orange,
      onPress: () => navigation.navigate('Home'),
    },
    {
      label: 'Schemes',
      icon: 'gift',
      bg: '#FEF3C7',
      color: '#D97706',
      onPress: () => navigation.navigate('Schemes'),
    },
    {
      label: 'Orders',
      icon: 'cube',
      bg: '#FEE2E2',
      color: '#DC2626',
      onPress: () => navigation.navigate('Orders'),
    },
    {
      label: 'Categories',
      icon: 'grid',
      bg: '#FFF1EC',
      color: COLORS.orange,
      onPress: () => navigation.navigate('Categories'),
    },
    {
      label: 'Wishlist',
      icon: 'heart',
      bg: '#FFE4E6',
      color: '#E11D48',
      onPress: () => navigation.navigate('Wishlist'),
    },
    {
      label: 'Cart',
      icon: 'cart',
      bg: '#FFEDD5',
      color: '#EA580C',
      onPress: () => navigation.navigate('Cart'),
    },
  ];

  const accountTiles: Array<{
    label: string;
    icon: keyof typeof Ionicons.glyphMap;
    bg: string;
    color: string;
    onPress: () => void;
  }> = [
    {
      label: 'My Account',
      icon: 'person',
      bg: '#DBEAFE',
      color: COLORS.navy,
      onPress: () => navigation.navigate('Profile'),
    },
    {
      label: 'Payment History',
      icon: 'document-text',
      bg: '#DCFCE7',
      color: COLORS.success,
      onPress: () => navigation.navigate('Payments'),
    },
    {
      label: 'Udhaar / Credit',
      icon: 'wallet',
      bg: '#FEF3C7',
      color: '#D97706',
      onPress: () => navigation.navigate('CreditDashboard'),
    },
    {
      label: 'Support',
      icon: 'headset',
      bg: '#E0E7FF',
      color: '#4338CA',
      onPress: handleSupport,
    },
    {
      label: 'Logout',
      icon: 'log-out',
      bg: '#FEE2E2',
      color: COLORS.danger,
      onPress: handleLogout,
    },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: '#F8FAFC' }}>
      {/* Clean Header matching MAKPOWER reference */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.navigate('Home')}>
          <Ionicons name="arrow-back" size={22} color={COLORS.navy} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>My Account</Text>
          <Text style={styles.headerSub}>Wholesale profile, credit & orders</Text>
        </View>
        <TouchableOpacity
          style={styles.searchCircle}
          onPress={() => navigation.navigate('ProductList')}
        >
          <Ionicons name="search" size={19} color={COLORS.navy} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 30 }}>
        {/* Retailer Profile Card with top orange accent bar */}
        <View style={styles.profileCard}>
          <View style={styles.topAccentLine} />
          <View style={styles.profileMain}>
            <View style={styles.avatarWrap}>
              <View style={styles.avatarBox}>
                <Ionicons name="person-circle" size={44} color={COLORS.orange} />
              </View>
              <View style={styles.onlineDot} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.ownerName}>{retailer?.shopName}</Text>
              <Text style={styles.subName}>{retailer?.ownerName}</Text>
              <Text style={styles.mobileText}>+91 {retailer?.mobile}</Text>
              <View style={styles.badgesRow}>
                <View style={styles.statusChip}>
                  <Text style={styles.statusChipText}>{retailer?.status}</Text>
                </View>
                <Text style={styles.idText}>ID: {retailerCode}</Text>
              </View>
            </View>
          </View>
          <View style={styles.profileFooter}>
            <Text style={styles.footerBrand}>ANMOL MOBILE</Text>
            <Text style={styles.footerAccess}>Account & Access</Text>
          </View>
        </View>

        {/* Primary Grid Section */}
        <View style={styles.sectionHeader}>
          <View style={styles.sectionLeft}>
            <View style={styles.accentBar} />
            <View>
              <Text style={styles.sectionTitle}>WHOLESALE MENU</Text>
              <Text style={styles.sectionSub}>Available features & access</Text>
            </View>
          </View>
          <View style={styles.countPill}>
            <Text style={styles.countPillText}>{primaryTiles.length} options</Text>
          </View>
        </View>

        <View style={styles.grid}>
          {primaryTiles.map((item) => (
            <TouchableOpacity
              key={item.label}
              style={styles.gridCard}
              onPress={item.onPress}
            >
              <View style={[styles.tileIconBox, { backgroundColor: item.bg }]}>
                <Ionicons name={item.icon} size={20} color={item.color} />
              </View>
              <View style={styles.tileBottom}>
                <Text style={styles.tileLabel}>{item.label}</Text>
                <Ionicons name="arrow-forward" size={14} color={COLORS.textMuted} />
              </View>
            </TouchableOpacity>
          ))}
        </View>

        {/* Account, Udhaar & Support Section */}
        <View style={[styles.sectionHeader, { marginTop: 18 }]}>
          <View style={styles.sectionLeft}>
            <View style={styles.accentBar} />
            <View>
              <Text style={styles.sectionTitle}>ACCOUNT, CREDIT & SUPPORT</Text>
              <Text style={styles.sectionSub}>Udhaar ledger, receipts & helpdesk</Text>
            </View>
          </View>
        </View>

        <View style={styles.grid}>
          {accountTiles.map((item) => (
            <TouchableOpacity
              key={item.label}
              style={styles.gridCard}
              onPress={item.onPress}
            >
              <View style={[styles.tileIconBox, { backgroundColor: item.bg }]}>
                <Ionicons name={item.icon} size={20} color={item.color} />
              </View>
              <View style={styles.tileBottom}>
                <Text
                  style={[
                    styles.tileLabel,
                    item.label === 'Logout' ? { color: COLORS.danger } : undefined,
                  ]}
                >
                  {item.label}
                </Text>
                <Ionicons name="arrow-forward" size={14} color={COLORS.textMuted} />
              </View>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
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
  profileCard: {
    backgroundColor: COLORS.white,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    elevation: 3,
    shadowColor: COLORS.navyDark,
    shadowOpacity: 0.06,
    shadowRadius: 8,
  },
  topAccentLine: { height: 4, backgroundColor: COLORS.orange },
  profileMain: { flexDirection: 'row', padding: 16, gap: 14, alignItems: 'center' },
  avatarWrap: { position: 'relative' },
  avatarBox: {
    width: 64,
    height: 64,
    borderRadius: 16,
    backgroundColor: COLORS.orangeSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  onlineDot: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: COLORS.success,
    borderWidth: 2,
    borderColor: COLORS.white,
  },
  ownerName: { fontSize: 17, fontWeight: '900', color: COLORS.text },
  subName: { fontSize: 13, fontWeight: '600', color: COLORS.textMuted },
  mobileText: { fontSize: 13, color: COLORS.textMuted, marginTop: 2 },
  badgesRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 },
  statusChip: {
    backgroundColor: COLORS.orangeSoft,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  statusChipText: { color: COLORS.orange, fontSize: 11, fontWeight: '800' },
  idText: { fontSize: 12, color: COLORS.textMuted, fontWeight: '700' },
  profileFooter: {
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  footerBrand: { color: COLORS.orange, fontSize: 11, fontWeight: '900', letterSpacing: 0.5 },
  footerAccess: { color: COLORS.textMuted, fontSize: 11 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 20,
    marginBottom: 12,
  },
  sectionLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  accentBar: { width: 3, height: 22, borderRadius: 2, backgroundColor: COLORS.orange },
  sectionTitle: { fontSize: 13, fontWeight: '900', color: COLORS.navy, letterSpacing: 0.4 },
  sectionSub: { fontSize: 11, color: COLORS.textMuted },
  countPill: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  countPillText: { fontSize: 11, fontWeight: '700', color: COLORS.orange },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10 },
  gridCard: {
    width: '48.4%',
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    elevation: 2,
    shadowColor: COLORS.navyDark,
    shadowOpacity: 0.04,
    shadowRadius: 6,
    gap: 14,
  },
  tileIconBox: {
    width: 40,
    height: 40,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  tileLabel: { fontSize: 13, fontWeight: '800', color: COLORS.text },
});
