import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Linking,
  TextInput,
  Modal,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../api/client';
import { COLORS } from '../theme/colors';

export function ProfileScreen({ navigation }: { navigation: any }) {
  const { retailer, support, refreshProfile, logout } = useAuth();
  const [editModal, setEditModal] = useState(false);
  const [ownerName, setOwnerName] = useState(retailer?.ownerName || '');
  const [gstin, setGstin] = useState(retailer?.gstin || '');
  const [email, setEmail] = useState(retailer?.email || '');
  const [saving, setSaving] = useState(false);

  async function saveProfile() {
    setSaving(true);
    try {
      await apiRequest('/api/retailer/me', {
        method: 'PATCH',
        body: JSON.stringify({
          ownerName: ownerName.trim(),
          gstin: gstin.trim().toUpperCase(),
          email: email.trim(),
        }),
      });
      await refreshProfile();
      setEditModal(false);
    } catch (err) {
      Alert.alert('Update Failed', err instanceof Error ? err.message : 'Invalid input');
    } finally {
      setSaving(false);
    }
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: COLORS.bg }} contentContainerStyle={{ paddingBottom: 32 }}>
      <View style={styles.header}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>
            {(retailer?.shopName || 'AM').slice(0, 2).toUpperCase()}
          </Text>
        </View>
        <Text style={styles.shopName}>{retailer?.shopName}</Text>
        <Text style={styles.ownerMeta}>
          {retailer?.ownerName} • +91 {retailer?.mobile}
        </Text>
        <View style={styles.verifiedBadge}>
          <Ionicons name="shield-checkmark" size={14} color={COLORS.white} />
          <Text style={styles.verifiedText}>VERIFIED B2B RETAILER</Text>
        </View>
      </View>

      <View style={{ padding: 16, gap: 12 }}>
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.cardTitle}>Business Details</Text>
            <TouchableOpacity onPress={() => setEditModal(true)}>
              <Text style={styles.editLink}>Edit</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.detailLine}>City: {retailer?.city}, {retailer?.state}</Text>
          <Text style={styles.detailLine}>GSTIN: {retailer?.gstin || 'Not provided'}</Text>
          <Text style={styles.detailLine}>Email: {retailer?.email || 'Not provided'}</Text>
          <Text style={styles.detailLine}>Type: {retailer?.businessType}</Text>
        </View>

        <TouchableOpacity
          style={styles.menuItem}
          onPress={() => navigation.navigate('Payments')}
        >
          <Ionicons name="receipt-outline" size={20} color={COLORS.navy} />
          <Text style={styles.menuText}>Payment History & Receipts</Text>
          <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
        </TouchableOpacity>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>ANMOL MOBILE Wholesale Support</Text>
          <Text style={styles.detailLine}>{support?.hours || 'Mon–Sat, 10 AM – 8 PM IST'}</Text>

          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
            <TouchableOpacity
              style={styles.supportBtn}
              onPress={() => Linking.openURL(`tel:${support?.phone || '+919876543210'}`)}
            >
              <Ionicons name="call" size={16} color={COLORS.white} />
              <Text style={styles.supportBtnText}>Call Desk</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.supportBtn, { backgroundColor: COLORS.success }]}
              onPress={() =>
                Linking.openURL(
                  `https://wa.me/${(support?.whatsapp || '919876543210').replace(/\D/g, '')}`
                )
              }
            >
              <Ionicons name="logo-whatsapp" size={16} color={COLORS.white} />
              <Text style={styles.supportBtnText}>WhatsApp</Text>
            </TouchableOpacity>
          </View>
        </View>

        <TouchableOpacity style={styles.logoutBtn} onPress={logout}>
          <Ionicons name="log-out-outline" size={18} color={COLORS.danger} />
          <Text style={styles.logoutText}>Sign Out</Text>
        </TouchableOpacity>
      </View>

      <Modal visible={editModal} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Update Business Profile</Text>
            <TextInput
              style={styles.input}
              placeholder="Owner Name"
              value={ownerName}
              onChangeText={setOwnerName}
            />
            <TextInput
              style={styles.input}
              placeholder="Email"
              autoCapitalize="none"
              value={email}
              onChangeText={setEmail}
            />
            <TextInput
              style={styles.input}
              placeholder="GSTIN (Optional)"
              autoCapitalize="characters"
              maxLength={15}
              value={gstin}
              onChangeText={setGstin}
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity
                style={[styles.mBtn, { backgroundColor: '#E2E8F0' }]}
                onPress={() => setEditModal(false)}
              >
                <Text style={{ fontWeight: '700' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.mBtn, { backgroundColor: COLORS.orange }]}
                disabled={saving}
                onPress={saveProfile}
              >
                <Text style={{ fontWeight: '800', color: COLORS.white }}>
                  {saving ? 'Saving...' : 'Save'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  header: {
    backgroundColor: COLORS.navy,
    paddingTop: 52,
    paddingBottom: 24,
    alignItems: 'center',
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  avatar: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: COLORS.orange,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  avatarText: { color: COLORS.white, fontSize: 22, fontWeight: '900' },
  shopName: { color: COLORS.white, fontSize: 20, fontWeight: '900' },
  ownerMeta: { color: 'rgba(255,255,255,0.78)', fontSize: 13, marginTop: 2 },
  verifiedBadge: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(22,163,74,0.3)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  verifiedText: { color: COLORS.white, fontSize: 11, fontWeight: '800' },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 6,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 15, fontWeight: '800', color: COLORS.navy },
  editLink: { fontSize: 13, fontWeight: '800', color: COLORS.orange },
  detailLine: { fontSize: 13, color: COLORS.textMuted },
  menuItem: {
    backgroundColor: COLORS.white,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  menuText: { flex: 1, fontSize: 14, fontWeight: '800', color: COLORS.navy },
  supportBtn: {
    flex: 1,
    backgroundColor: COLORS.navy,
    borderRadius: 10,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  supportBtnText: { color: COLORS.white, fontWeight: '800', fontSize: 13 },
  logoutBtn: {
    backgroundColor: COLORS.dangerSoft,
    borderRadius: 12,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  logoutText: { color: COLORS.danger, fontWeight: '800', fontSize: 15 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(6,19,38,0.6)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: { backgroundColor: COLORS.white, borderRadius: 16, padding: 18, gap: 10 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: COLORS.navy },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 10,
    fontSize: 14,
  },
  mBtn: { flex: 1, padding: 12, borderRadius: 10, alignItems: 'center' },
});
