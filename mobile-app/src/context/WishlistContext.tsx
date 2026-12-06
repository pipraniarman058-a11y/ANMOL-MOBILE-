import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { Product } from '../types';
import { useAuth } from './AuthContext';
import { useSocket } from './SocketContext';

interface WishlistContextValue {
  items: Product[];
  isWishlisted: (productId: string) => boolean;
  toggleWishlist: (product: Product) => void;
  removeFromWishlist: (productId: string) => void;
}

const WishlistContext = createContext<WishlistContextValue>({
  items: [],
  isWishlisted: () => false,
  toggleWishlist: () => undefined,
  removeFromWishlist: () => undefined,
});

export function WishlistProvider({ children }: { children: React.ReactNode }) {
  const { retailer } = useAuth();
  const { subscribeProducts } = useSocket();
  const [items, setItems] = useState<Product[]>([]);

  const storageKey = `anmol_wishlist_${retailer?._id || 'guest'}`;

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const raw =
          Platform.OS === 'web'
            ? window.localStorage.getItem(storageKey)
            : await SecureStore.getItemAsync(storageKey);
        if (!active) return;
        setItems(raw ? (JSON.parse(raw) as Product[]) : []);
      } catch {
        if (active) setItems([]);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [storageKey]);

  const persist = useCallback(
    async (next: Product[]) => {
      const serialized = JSON.stringify(next);
      try {
        if (Platform.OS === 'web') {
          window.localStorage.setItem(storageKey, serialized);
        } else {
          await SecureStore.setItemAsync(storageKey, serialized);
        }
      } catch {
        // ignore storage quota failure
      }
    },
    [storageKey]
  );

  useEffect(() => {
    return subscribeProducts((event) => {
      setItems((prev) => {
        let next = prev;
        if (event.type === 'cleared') {
          next = [];
        } else if (event.type === 'deleted') {
          next = prev.filter((p) => p._id !== event.productId);
        } else if (event.type === 'updated') {
          if (event.product.isActive === false) {
            next = prev.filter((p) => p._id !== event.product._id);
          } else {
            next = prev.map((p) => (p._id === event.product._id ? event.product : p));
          }
        }
        if (next !== prev) persist(next);
        return next;
      });
    });
  }, [persist, subscribeProducts]);

  const isWishlisted = useCallback(
    (productId: string) => items.some((p) => p._id === productId),
    [items]
  );

  const toggleWishlist = useCallback(
    (product: Product) => {
      setItems((prev) => {
        const exists = prev.some((p) => p._id === product._id);
        const next = exists ? prev.filter((p) => p._id !== product._id) : [product, ...prev];
        persist(next);
        return next;
      });
    },
    [persist]
  );

  const removeFromWishlist = useCallback(
    (productId: string) => {
      setItems((prev) => {
        const next = prev.filter((p) => p._id !== productId);
        persist(next);
        return next;
      });
    },
    [persist]
  );

  return (
    <WishlistContext.Provider
      value={{ items, isWishlisted, toggleWishlist, removeFromWishlist }}
    >
      {children}
    </WishlistContext.Provider>
  );
}

export function useWishlist() {
  return useContext(WishlistContext);
}
