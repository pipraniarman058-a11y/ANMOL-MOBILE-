import React, { useEffect, useState } from 'react';
import { Image, ImageResizeMode, StyleProp, ImageStyle, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { resolveImageUrl, resolveRawImageUrl } from '../api/client';
import { COLORS } from '../theme/colors';

interface SmartImageProps {
  src?: string;
  widthHint?: number;
  style?: StyleProp<ImageStyle>;
  resizeMode?: ImageResizeMode;
  fallbackBrand?: string;
  iconSize?: number;
}

/**
 * Resilient React Native Image wrapper:
 * 1) Tries optimized CDN URL
 * 2) Falls back to raw untransformed URL on first error
 * 3) Retries transient failures before showing clean ANMOL MOBILE placeholder
 */
export function SmartImage({
  src,
  widthHint = 600,
  style,
  resizeMode = 'cover',
  fallbackBrand = 'ANMOL MOBILE',
  iconSize = 34,
}: SmartImageProps) {
  const optimizedUri = resolveImageUrl(src, widthHint);
  const rawUri = resolveRawImageUrl(src);
  const [attempt, setAttempt] = useState(0);
  const [uri, setUri] = useState<string | undefined>(optimizedUri);
  const [failed, setFailed] = useState(!optimizedUri);

  useEffect(() => {
    setAttempt(0);
    setUri(optimizedUri);
    setFailed(!optimizedUri);
  }, [optimizedUri]);

  useEffect(() => {
    if (attempt === 0) return;
    if (attempt === 1 && rawUri && rawUri !== optimizedUri) {
      setUri(rawUri);
      return;
    }
    if ((attempt === 1 || attempt === 2) && rawUri) {
      const delay = attempt === 1 ? 700 : 1800;
      const timer = setTimeout(() => {
        const sep = rawUri.includes('?') ? '&' : '?';
        setUri(`${rawUri}${sep}_r=${attempt}`);
      }, delay);
      return () => clearTimeout(timer);
    }
    setFailed(true);
  }, [attempt, rawUri, optimizedUri]);

  if (failed || !uri) {
    return (
      <View style={styles.placeholder}>
        <Ionicons name="phone-portrait-outline" size={iconSize} color={COLORS.navy} />
        <Text style={styles.brandText} numberOfLines={1}>
          {fallbackBrand}
        </Text>
      </View>
    );
  }

  return (
    <Image
      source={{ uri }}
      style={style}
      resizeMode={resizeMode}
      onError={() => setAttempt((a) => a + 1)}
    />
  );
}

const styles = StyleSheet.create({
  placeholder: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: '#F8FAFC',
  },
  brandText: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.navy,
  },
});
