import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AuthStackParamList } from './LoginScreen';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../theme/colors';
import { Retailer } from '../types';

type Props = NativeStackScreenProps<AuthStackParamList, 'Register'>;

const BUSINESS_TYPES = [
  { label: 'Proprietorship', value: 'PROPRIETORSHIP' },
  { label: 'Partnership', value: 'PARTNERSHIP' },
  { label: 'Pvt Ltd', value: 'PVT_LTD' },
  { label: 'LLP', value: 'LLP' },
  { label: 'Other', value: 'OTHER' },
];

export function RegisterScreen({ route }: Props) {
  const { mobile } = route.params;
  const { setAuthenticatedRetailer } = useAuth();
  const [loading, setLoading] = useState(false);

  const [form, setForm] = useState({
    ownerName: '',
    shopName: '',
    email: '',
    gstin: '',
    businessType: 'PROPRIETORSHIP',
    yearsInBusiness: '',
    monthlyTurnoverEstimate: '',
    businessNotes: '',
    addressLine1: '',
    addressLine2: '',
    landmark: '',
    city: '',
    state: '',
    pincode: '',
  });

  function update(key: keyof typeof form, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit() {
    if (!form.ownerName.trim() || !form.shopName.trim() || !form.addressLine1.trim()) {
      Alert.alert('Required Fields', 'Owner name, shop name, and shop address are required.');
      return;
    }
    if (!form.city.trim() || !form.state.trim() || !/^[1-9][0-9]{5}$/.test(form.pincode.trim())) {
      Alert.alert('Invalid Address', 'Please enter a valid city, state, and 6-digit pincode.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<{
        accessToken: string;
        refreshToken: string;
        retailer: Retailer;
      }>('/api/auth/retailer/register', {
        method: 'POST',
        body: JSON.stringify({
          mobile,
          ownerName: form.ownerName.trim(),
          shopName: form.shopName.trim(),
          email: form.email.trim(),
          gstin: form.gstin.trim().toUpperCase(),
          businessType: form.businessType,
          yearsInBusiness: form.yearsInBusiness ? Number(form.yearsInBusiness) : undefined,
          monthlyTurnoverEstimate: form.monthlyTurnoverEstimate.trim() || undefined,
          businessNotes: form.businessNotes.trim() || undefined,
          addressLine1: form.addressLine1.trim(),
          addressLine2: form.addressLine2.trim() || undefined,
          landmark: form.landmark.trim() || undefined,
          city: form.city.trim(),
          state: form.state.trim(),
          pincode: form.pincode.trim(),
        }),
      });

      await setAuthenticatedRetailer(res.retailer, res.accessToken, res.refreshToken);
    } catch (err) {
      Alert.alert('Registration Failed', err instanceof Error ? err.message : 'Please check inputs');
    } finally {
      setLoading(false);
    }
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Text style={styles.title}>Retailer Shop Registration</Text>
        <Text style={styles.subtitle}>
          Verified mobile: +91 {mobile}. Your application will be reviewed by ANMOL MOBILE Admin.
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Owner & Shop Details</Text>
        <Text style={styles.label}>Owner Full Name *</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. Suresh Gupta"
          value={form.ownerName}
          onChangeText={(v) => update('ownerName', v)}
        />

        <Text style={styles.label}>Shop / Firm Name *</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. Gupta Mobile Zone"
          value={form.shopName}
          onChangeText={(v) => update('shopName', v)}
        />

        <Text style={styles.label}>Business Email (Optional)</Text>
        <TextInput
          style={styles.input}
          keyboardType="email-address"
          autoCapitalize="none"
          placeholder="shop@example.com"
          value={form.email}
          onChangeText={(v) => update('email', v)}
        />

        <Text style={styles.label}>GSTIN (Optional)</Text>
        <TextInput
          style={styles.input}
          autoCapitalize="characters"
          maxLength={15}
          placeholder="27AABCU9603R1ZM"
          value={form.gstin}
          onChangeText={(v) => update('gstin', v)}
        />

        <Text style={styles.label}>Business Type</Text>
        <View style={styles.chipsRow}>
          {BUSINESS_TYPES.map((bt) => (
            <TouchableOpacity
              key={bt.value}
              style={[
                styles.chip,
                form.businessType === bt.value && styles.chipActive,
              ]}
              onPress={() => update('businessType', bt.value)}
            >
              <Text
                style={[
                  styles.chipText,
                  form.businessType === bt.value && styles.chipTextActive,
                ]}
              >
                {bt.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Years in Business</Text>
            <TextInput
              style={styles.input}
              keyboardType="number-pad"
              placeholder="e.g. 4"
              value={form.yearsInBusiness}
              onChangeText={(v) => update('yearsInBusiness', v)}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Est. Monthly Purchase</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. ₹1L - ₹3L"
              value={form.monthlyTurnoverEstimate}
              onChangeText={(v) => update('monthlyTurnoverEstimate', v)}
            />
          </View>
        </View>

        <Text style={[styles.sectionTitle, { marginTop: 18 }]}>Shop Delivery Address</Text>

        <Text style={styles.label}>Shop Address Line 1 *</Text>
        <TextInput
          style={styles.input}
          placeholder="Shop No, Building, Market Name"
          value={form.addressLine1}
          onChangeText={(v) => update('addressLine1', v)}
        />

        <Text style={styles.label}>Address Line 2 / Landmark</Text>
        <TextInput
          style={styles.input}
          placeholder="Near Main Chowk"
          value={form.addressLine2}
          onChangeText={(v) => update('addressLine2', v)}
        />

        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>City *</Text>
            <TextInput
              style={styles.input}
              placeholder="City"
              value={form.city}
              onChangeText={(v) => update('city', v)}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>State *</Text>
            <TextInput
              style={styles.input}
              placeholder="State"
              value={form.state}
              onChangeText={(v) => update('state', v)}
            />
          </View>
        </View>

        <Text style={styles.label}>Pincode *</Text>
        <TextInput
          style={styles.input}
          keyboardType="number-pad"
          maxLength={6}
          placeholder="6-digit Pincode"
          value={form.pincode}
          onChangeText={(v) => update('pincode', v)}
        />

        <Text style={styles.label}>Business Notes (Optional)</Text>
        <TextInput
          style={[styles.input, { minHeight: 68, textAlignVertical: 'top' }]}
          multiline
          placeholder="Major categories you sell (covers, chargers, audio...)"
          value={form.businessNotes}
          onChangeText={(v) => update('businessNotes', v)}
        />

        <TouchableOpacity
          style={styles.submitBtn}
          disabled={loading}
          onPress={handleSubmit}
        >
          {loading ? (
            <ActivityIndicator color={COLORS.white} />
          ) : (
            <Text style={styles.submitText}>Submit for Admin Approval</Text>
          )}
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 16, paddingBottom: 40 },
  header: { marginBottom: 14, paddingTop: 12 },
  title: { fontSize: 22, fontWeight: '800', color: COLORS.navy },
  subtitle: { fontSize: 13, color: COLORS.textMuted, marginTop: 4 },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: COLORS.navy, marginBottom: 10 },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.navy, marginTop: 10, marginBottom: 5 },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    backgroundColor: '#F8FAFC',
    color: COLORS.text,
  },
  row: { flexDirection: 'row', gap: 10 },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: '#F8FAFC',
  },
  chipActive: { backgroundColor: COLORS.navy, borderColor: COLORS.navy },
  chipText: { fontSize: 12, fontWeight: '600', color: COLORS.text },
  chipTextActive: { color: COLORS.white },
  submitBtn: {
    marginTop: 22,
    backgroundColor: COLORS.orange,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  submitText: { color: COLORS.white, fontSize: 15, fontWeight: '800' },
});
