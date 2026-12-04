import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { COLORS } from '../theme/colors';

interface Props {
  html: string;
  onMessage: (data: string) => void;
}

export function RazorpayWebView({ onMessage }: Props) {
  return (
    <View style={styles.box}>
      <Text style={styles.title}>Razorpay Checkout on Android</Text>
      <Text style={styles.sub}>
        Online Razorpay WebView checkout runs inside the Android app. On web preview, please use Cash or Udhaar, or test Razorpay in the Android Emulator.
      </Text>
      <TouchableOpacity
        style={styles.btn}
        onPress={() => onMessage(JSON.stringify({ type: 'DISMISSED' }))}
      >
        <Text style={styles.btnText}>Return to Order</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: COLORS.navy },
  title: { color: COLORS.white, fontSize: 18, fontWeight: '800', marginBottom: 8 },
  sub: { color: 'rgba(255,255,255,0.8)', textAlign: 'center', marginBottom: 18 },
  btn: { backgroundColor: COLORS.orange, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 10 },
  btnText: { color: COLORS.white, fontWeight: '800' },
});
