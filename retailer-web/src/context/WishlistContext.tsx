import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Product } from '../types';
import { useAuth } from './AuthContext';
import { useSocket } from './SocketContext';

interface WishlistContextValue {
  items: Product[];
  isWishlisted: (productId: string) => boolean;
  toggleWishlist: (product: Product) => void;
}

const WishlistContext = createContext<WishlistContextValue>({
  items: [],
  isWishlisted: () => false,
  toggleWishlist: () => undefined,
});

export function WishlistProvider({ children }: { children: React.ReactNode }) {
  const { retailer } = useAuth();
  const { subscribe } = useSocket();
  const key = `anmol_web_wishlist_${retailer?._id || 'guest'}`;

  const [items, setItems] = useState<Product[]>(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as Product[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      setItems(raw ? (JSON.parse(raw) as Product[]) : []);
    } catch {
      setItems([]);
    }
  }, [key]);

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(items));
    } catch {
      // ignore storage failure
    }
  }, [items, key]);

  useEffect(() => {
    return subscribe((ev) => {
      if (ev.type === 'product:deleted') {
        setItems((prev) => prev.filter((p) => p._id !== ev.productId));
      } else if (ev.type === 'product:updated') {
        if (ev.product.isActive === false) {
          setItems((prev) => prev.filter((p) => p._id !== ev.product._id));
        } else {
          setItems((prev) => prev.map((p) => (p._id === ev.product._id ? ev.product : p)));
        }
      }
    });
  }, [subscribe]);

  const isWishlisted = useCallback(
    (productId: string) => items.some((p) => p._id === productId),
    [items]
  );

  const toggleWishlist = useCallback((product: Product) => {
    setItems((prev) =>
      prev.some((p) => p._id === product._id)
        ? prev.filter((p) => p._id !== product._id)
        : [product, ...prev]
    );
  }, []);

  return (
    <WishlistContext.Provider value={{ items, isWishlisted, toggleWishlist }}>
      {children}
    </WishlistContext.Provider>
  );
}

export function useWishlist() {
  return useContext(WishlistContext);
}
