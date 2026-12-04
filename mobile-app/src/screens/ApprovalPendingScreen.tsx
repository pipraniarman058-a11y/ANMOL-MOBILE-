import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Linking,
  AppState,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../theme/colors';

export function ApprovalPendingScreen() {
  const { retailer, support, refreshProfile, logout } = useAuth();
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => {
      refreshProfile().catch(() => undefined);
    }, 8000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        refreshProfile().catch(() => undefined);
      }
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [refreshProfile]);

  async function handleCheckStatus() {
    setChecking(true);
    await refreshProfile();
    setChecking(false);
  }

  const isRejected = retailer?.status === 'REJECTED' || retailer?.status === 'SUSPENDED';

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <View
          style={[
            styles.iconCircle,
            { backgroundColor: isRejected ? COLORS.dangerSoft : COLORS.orangeSoft },
          ]}
        >
          <Ionicons
            name={isRejected ? 'alert-circle' : 'time'}
            size={44}
            color={isRejected ? COLORS.danger : COLORS.orange}
          />
        </View>

        <Text style={styles.title}>
          {isRejected ? `Account ${retailer?.status}` : 'Approval Pending'}
        </Text>

        <Text style={styles.shopBadge}>{retailer?.shopName}</Text>

        <Text style={styles.desc}>
          {isRejected
            ? retailer?.rejectionReason ||
              'Your retailer application was not approved. Please contact ANMOL MOBILE support.'
            : 'Thank you for registering with ANMOL MOBILE. Our wholesale verification team is reviewing your shop details. Once approved, you will unlock exclusive wholesale prices and ordering.'}
        </Text>

        <View style={styles.metaBox}>
          <Text style={styles.metaLine}>Owner: {retailer?.ownerName}</Text>
          <Text style={styles.metaLine}>Mobile: +91 {retailer?.mobile}</Text>
          <Text style={styles.metaLine}>
            City: {retailer?.city}, {retailer?.state}
          </Text>
          <Text style={styles.metaLine}>Status: {retailer?.status}</Text>
        </View>

        <TouchableOpacity
          style={styles.refreshBtn}
          onPress={handleCheckStatus}
          disabled={checking}
        >
          {checking ? (
            <ActivityIndicator color={COLORS.white} />
          ) : (
            <>
              <Ionicons name="refresh" size={18} color={COLORS.white} />
              <Text style={styles.refreshText}>Refresh Approval Status</Text>
            </>
          )}
        </TouchableOpacity>

        {support?.phone && (
          <TouchableOpacity
            style={styles.supportBtn}
            onPress={() => Linking.openURL(`tel:${support.phone}`)}
          >
            <Ionicons name="call-outline" size={18} color={COLORS.navy} />
            <Text style={styles.supportText}>Call Wholesale Desk ({support.phone})</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity style={styles.logoutBtn} onPress={logout}>
          <Text style={styles.logoutText}>Sign Out</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.navy,
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
  },
  iconCircle: {
    width: 82,
    height: 82,
    borderRadius: 41,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  title: { fontSize: 22, fontWeight: '800', color: COLORS.navy },
  shopBadge: {
    marginTop: 6,
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.orange,
  },
  desc: {
    marginTop: 12,
    fontSize: 14,
    color: COLORS.textMuted,
    textAlign: 'center',
    lineHeight: 20,
  },
  metaBox: {
    width: '100%',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 14,
    marginTop: 18,
    gap: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  metaLine: { fontSize: 13, color: COLORS.text, fontWeight: '600' },
  refreshBtn: {
    width: '100%',
    marginTop: 20,
    backgroundColor: COLORS.orange,
    borderRadius: 12,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  refreshText: { color: COLORS.white, fontWeight: '800', fontSize: 15 },
  supportBtn: {
    width: '100%',
    marginTop: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  supportText: { color: COLORS.navy, fontWeight: '700', fontSize: 13 },
  logoutBtn: { marginTop: 16, padding: 8 },
  logoutText: { color: COLORS.danger, fontWeight: '700', fontSize: 14 },
});
