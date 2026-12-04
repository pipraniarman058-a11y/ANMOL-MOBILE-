import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
  ScrollView,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../theme/colors';
import { Retailer } from '../types';

export type AuthStackParamList = {
  Login: undefined;
  Register: { mobile: string };
};

type Props = NativeStackScreenProps<AuthStackParamList, 'Login'>;

export function LoginScreen({ navigation }: Props) {
  const { setAuthenticatedRetailer } = useAuth();
  const [mobile, setMobile] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleRequestOtp() {
    const cleaned = mobile.replace(/\D/g, '');
    if (!/^[6-9]\d{9}$/.test(cleaned)) {
      Alert.alert('Invalid Mobile', 'Please enter a valid 10-digit Indian mobile number.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<{
        mobile: string;
        expiresInMinutes: number;
        devOtp?: string;
      }>('/api/auth/retailer/request-otp', {
        method: 'POST',
        body: JSON.stringify({ mobile: cleaned }),
      });
      setOtpSent(true);
      setDevOtpHint(res.devOtp ?? null);
    } catch (err) {
      Alert.alert('OTP Error', err instanceof Error ? err.message : 'Unable to send OTP');
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp() {
    const cleanedMobile = mobile.replace(/\D/g, '');
    if (!/^\d{6}$/.test(otp.trim())) {
      Alert.alert('Invalid OTP', 'Please enter the 6-digit OTP.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<{
        isRegistered: boolean;
        requiresRegistration: boolean;
        accessToken?: string;
        refreshToken?: string;
        retailer?: Retailer;
      }>('/api/auth/retailer/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ mobile: cleanedMobile, otp: otp.trim() }),
      });

      if (res.requiresRegistration || !res.isRegistered) {
        navigation.navigate('Register', { mobile: cleanedMobile });
        return;
      }

      if (res.retailer && res.accessToken && res.refreshToken) {
        await setAuthenticatedRetailer(res.retailer, res.accessToken, res.refreshToken);
      }
    } catch (err) {
      Alert.alert('Verification Failed', err instanceof Error ? err.message : 'Invalid OTP');
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: COLORS.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
        <LinearGradient colors={[COLORS.navyDark, COLORS.navy]} style={styles.hero}>
          <View style={styles.logoBadge}>
            <Text style={styles.logoText}>AM</Text>
          </View>
          <Text style={styles.brand}>ANMOL MOBILE</Text>
          <Text style={styles.tagline}>
            Direct Factory Wholesale Mobile Accessories for Verified Retailers
          </Text>
        </LinearGradient>

        <View style={styles.card}>
          <Text style={styles.heading}>Retailer Sign In / Register</Text>
          <Text style={styles.subtext}>
            Enter your shop mobile number to receive a 6-digit OTP. New shopkeepers will complete a quick KYC registration.
          </Text>

          <Text style={styles.label}>Mobile Number</Text>
          <View style={styles.phoneWrap}>
            <Text style={styles.countryCode}>+91</Text>
            <TextInput
              style={styles.phoneInput}
              keyboardType="number-pad"
              maxLength={10}
              placeholder="98XXXXXXXX"
              placeholderTextColor="#94A3B8"
              value={mobile}
              editable={!otpSent}
              onChangeText={setMobile}
            />
            {otpSent && (
              <TouchableOpacity
                onPress={() => {
                  setOtpSent(false);
                  setOtp('');
                  setDevOtpHint(null);
                }}
              >
                <Text style={styles.changeLink}>Change</Text>
              </TouchableOpacity>
            )}
          </View>

          {otpSent && (
            <>
              <Text style={[styles.label, { marginTop: 16 }]}>Enter 6-Digit OTP</Text>
              <TextInput
                style={styles.input}
                keyboardType="number-pad"
                maxLength={6}
                placeholder="• • • • • •"
                placeholderTextColor="#94A3B8"
                value={otp}
                onChangeText={setOtp}
              />
              {devOtpHint && (
                <View style={styles.devBanner}>
                  <Ionicons name="information-circle" size={16} color={COLORS.navy} />
                  <Text style={styles.devText}>Dev Mode OTP: {devOtpHint}</Text>
                </View>
              )}
            </>
          )}

          <TouchableOpacity
            style={[styles.primaryBtn, loading && { opacity: 0.7 }]}
            disabled={loading}
            onPress={otpSent ? handleVerifyOtp : handleRequestOtp}
          >
            {loading ? (
              <ActivityIndicator color={COLORS.white} />
            ) : (
              <>
                <Text style={styles.primaryBtnText}>
                  {otpSent ? 'Verify & Continue' : 'Send OTP'}
                </Text>
                <Ionicons name="arrow-forward" size={18} color={COLORS.white} />
              </>
            )}
          </TouchableOpacity>

          {otpSent && (
            <TouchableOpacity style={styles.resendBtn} onPress={handleRequestOtp} disabled={loading}>
              <Text style={styles.resendText}>Resend OTP</Text>
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  hero: {
    paddingTop: 64,
    paddingBottom: 46,
    paddingHorizontal: 24,
    alignItems: 'center',
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  logoBadge: {
    width: 64,
    height: 64,
    borderRadius: 18,
    backgroundColor: COLORS.orange,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  logoText: {
    color: COLORS.white,
    fontSize: 24,
    fontWeight: '900',
  },
  brand: {
    color: COLORS.white,
    fontSize: 24,
    fontWeight: '900',
    letterSpacing: 1,
  },
  tagline: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 6,
    maxWidth: 300,
  },
  card: {
    margin: 20,
    marginTop: -22,
    backgroundColor: COLORS.white,
    borderRadius: 18,
    padding: 22,
    elevation: 4,
    shadowColor: COLORS.navyDark,
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  heading: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.navy,
  },
  subtext: {
    fontSize: 13,
    color: COLORS.textMuted,
    marginTop: 4,
    marginBottom: 18,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.navy,
    marginBottom: 6,
  },
  phoneWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    backgroundColor: '#F8FAFC',
  },
  countryCode: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.navy,
    paddingRight: 10,
    borderRightWidth: 1,
    borderRightColor: COLORS.border,
  },
  phoneInput: {
    flex: 1,
    paddingVertical: 13,
    paddingHorizontal: 10,
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text,
  },
  changeLink: {
    color: COLORS.orange,
    fontWeight: '700',
    fontSize: 13,
  },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: 4,
    textAlign: 'center',
    backgroundColor: '#F8FAFC',
    color: COLORS.text,
  },
  devBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.infoSoft,
    padding: 10,
    borderRadius: 10,
    marginTop: 10,
  },
  devText: {
    color: COLORS.navy,
    fontWeight: '700',
    fontSize: 12,
  },
  primaryBtn: {
    marginTop: 20,
    backgroundColor: COLORS.orange,
    borderRadius: 12,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnText: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: '800',
  },
  resendBtn: {
    alignItems: 'center',
    marginTop: 14,
  },
  resendText: {
    color: COLORS.navy,
    fontWeight: '700',
    fontSize: 13,
  },
});
