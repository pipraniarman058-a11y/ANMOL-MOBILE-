import React, { useEffect, useState } from 'react';
import { resolveImageUrl, resolveRawImageUrl } from '../api/client';

interface SmartImageProps {
  src?: string;
  alt?: string;
  widthHint?: number;
  className?: string;
  style?: React.CSSProperties;
  loading?: 'lazy' | 'eager';
  fallbackLabel?: string;
  fallbackFontSize?: number;
}

/**
 * Resilient product image renderer:
 * 1) Tries optimized CDN URL
 * 2) Falls back immediately to untransformed raw URL if CDN transform fails
 * 3) Retries transient network errors with cache-busting backoff
 * 4) Renders clean branded placeholder instead of broken browser image icons
 */
export function SmartImage({
  src,
  alt = '',
  widthHint = 600,
  className,
  style,
  loading = 'lazy',
  fallbackLabel = 'ANMOL MOBILE',
  fallbackFontSize = 11,
}: SmartImageProps) {
  const optimizedUrl = resolveImageUrl(src, widthHint);
  const rawUrl = resolveRawImageUrl(src);

  const [attempt, setAttempt] = useState(0);
  const [resolvedSrc, setResolvedSrc] = useState<string | undefined>(optimizedUrl);
  const [failed, setFailed] = useState(!optimizedUrl);

  useEffect(() => {
    setAttempt(0);
    setResolvedSrc(optimizedUrl);
    setFailed(!optimizedUrl);
  }, [optimizedUrl]);

  useEffect(() => {
    if (attempt === 0) return;
    if (attempt === 1 && rawUrl && rawUrl !== optimizedUrl) {
      setResolvedSrc(rawUrl);
      return;
    }
    if ((attempt === 1 || attempt === 2) && rawUrl) {
      const delay = attempt === 1 ? 700 : 1800;
      const timer = window.setTimeout(() => {
        const sep = rawUrl.includes('?') ? '&' : '?';
        setResolvedSrc(`${rawUrl}${sep}_r=${attempt}`);
      }, delay);
      return () => window.clearTimeout(timer);
    }
    setFailed(true);
  }, [attempt, rawUrl, optimizedUrl]);

  if (failed || !resolvedSrc) {
    return (
      <div
        className={className}
        style={{
          width: '100%',
          height: '100%',
          display: 'grid',
          placeItems: 'center',
          background: '#f8fafc',
          color: '#94a3b8',
          fontWeight: 800,
          fontSize: fallbackFontSize,
          textAlign: 'center',
          padding: 6,
          ...style,
        }}
      >
        {fallbackLabel}
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      className={className}
      style={style}
      loading={loading}
      decoding="async"
      onError={() => setAttempt((a) => a + 1)}
    />
  );
}
