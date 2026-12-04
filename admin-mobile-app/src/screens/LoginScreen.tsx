import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../theme/colors';

export function LoginScreen() {
  const { login } = useAuth();
  const [email, setEmail] = useState('admin@anmolmobile.in');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleLogin() {
    if (!email.trim() || !password) {
      Alert.alert('Required', 'Please enter admin email and password.');
      return;
    }
    setLoading(true);
    try {
      await login(email.trim(), password);
    } catch (err) {
      Alert.alert('Login Failed', err instanceof Error ? err.message : 'Invalid credentials');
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
          <View style={styles.badge}>
            <Ionicons name="shield-checkmark" size={30} color={COLORS.white} />
          </View>
          <Text style={styles.brand}>ANMOL ADMIN</Text>
          <Text style={styles.sub}>ANMOL MOBILE B2B Operations Control</Text>
        </LinearGradient>

        <View style={styles.card}>
          <Text style={styles.title}>Admin Sign In</Text>
          <Text style={styles.subtitle}>
            Approve retailers, manage wholesale inventory, orders, and Udhaar credit.
          </Text>

          <Text style={styles.label}>Admin Email</Text>
          <TextInput
            style={styles.input}
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
            placeholder="admin@anmolmobile.in"
          />

          <Text style={styles.label}>Password</Text>
          <TextInput
            style={styles.input}
            secureTextEntry
            value={password}
            onChangeText={setPassword}
            placeholder="Enter admin password"
          />

          <TouchableOpacity
            style={[styles.btn, loading && { opacity: 0.7 }]}
            disabled={loading}
            onPress={handleLogin}
          >
            {loading ? (
              <ActivityIndicator color={COLORS.white} />
            ) : (
              <>
                <Ionicons name="lock-open-outline" size={18} color={COLORS.white} />
                <Text style={styles.btnText}>Sign In to Admin App</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  hero: {
    paddingTop: 72,
    paddingBottom: 52,
    alignItems: 'center',
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  badge: {
    width: 66,
    height: 66,
    borderRadius: 18,
    backgroundColor: COLORS.orange,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  brand: { color: COLORS.white, fontSize: 24, fontWeight: '900', letterSpacing: 1.2 },
  sub: { color: 'rgba(255,255,255,0.75)', fontSize: 12, marginTop: 4 },
  card: {
    margin: 20,
    marginTop: -24,
    backgroundColor: COLORS.white,
    borderRadius: 18,
    padding: 22,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  title: { fontSize: 20, fontWeight: '800', color: COLORS.navy },
  subtitle: { fontSize: 13, color: COLORS.textMuted, marginTop: 4, marginBottom: 14 },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.navy, marginTop: 10, marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 15,
    backgroundColor: '#F8FAFC',
  },
  btn: {
    marginTop: 22,
    backgroundColor: COLORS.orange,
    borderRadius: 12,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  btnText: { color: COLORS.white, fontSize: 15, fontWeight: '800' },
});
