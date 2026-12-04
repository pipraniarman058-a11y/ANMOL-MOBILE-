import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, ActivityIndicator } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { COLORS } from '../theme/colors';

export function SplashScreen() {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.88)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 650,
        useNativeDriver: true,
      }),
      Animated.spring(scaleAnim, {
        toValue: 1,
        friction: 6,
        useNativeDriver: true,
      }),
    ]).start();
  }, [fadeAnim, scaleAnim]);

  return (
    <LinearGradient
      colors={[COLORS.navyDark, COLORS.navy, COLORS.navyLight]}
      style={styles.container}
    >
      <Animated.View
        style={[
          styles.brandWrap,
          { opacity: fadeAnim, transform: [{ scale: scaleAnim }] },
        ]}
      >
        <View style={styles.logoBadge}>
          <Text style={styles.logoText}>AM</Text>
        </View>
        <Text style={styles.title}>ANMOL MOBILE</Text>
        <Text style={styles.subtitle}>B2B WHOLESALE ACCESSORIES HUB</Text>
        <View style={styles.pill}>
          <Text style={styles.pillText}>AUTHORIZED RETAILERS ONLY</Text>
        </View>
      </Animated.View>

      <View style={styles.footer}>
        <ActivityIndicator color={COLORS.orange} size="small" />
        <Text style={styles.footerText}>Loading wholesale catalog...</Text>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  brandWrap: {
    alignItems: 'center',
  },
  logoBadge: {
    width: 88,
    height: 88,
    borderRadius: 24,
    backgroundColor: COLORS.orange,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
    elevation: 8,
  },
  logoText: {
    color: COLORS.white,
    fontSize: 34,
    fontWeight: '900',
    letterSpacing: 1,
  },
  title: {
    color: COLORS.white,
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: 1.5,
  },
  subtitle: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 6,
    letterSpacing: 1.2,
  },
  pill: {
    marginTop: 16,
    backgroundColor: 'rgba(255,107,26,0.2)',
    borderColor: COLORS.orange,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
  },
  pillText: {
    color: COLORS.orange,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  footer: {
    position: 'absolute',
    bottom: 48,
    alignItems: 'center',
    gap: 8,
  },
  footerText: {
    color: 'rgba(255,255,255,0.65)',
    fontSize: 12,
  },
});
