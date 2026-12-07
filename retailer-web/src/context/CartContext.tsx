import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest } from '../api/client';
import { CartSummary, Product } from '../types';
import { useAuth } from './AuthContext';

interface ToastState {
  message: string;
  tone: 'success' | 'error';
}

interface CartContextValue {
  cart: CartSummary;
  loading: boolean;
  toast: ToastState | null;
  showToast: (message: string, tone?: 'success' | 'error') => void;
  refreshCart: () => Promise<void>;
  addToCart: (product: Product, quantity?: number) => Promise<boolean>;
  setCartItemQuantity: (product: Product, quantity: number, silent?: boolean) => Promise<boolean>;
  updateCartItem: (productId: string, quantity: number) => Promise<void>;
  removeCartItem: (productId: string) => Promise<void>;
  clearCart: () => Promise<void>;
}

const emptyCart: CartSummary = {
  items: [],
  subtotal: 0,
  gstAmount: 0,
  shippingFee: 0,
  totalAmount: 0,
  totalUnits: 0,
  freeShippingThreshold: 0,
  hasIssues: false,
};

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { isApproved } = useAuth();
  const [cart, setCart] = useState<CartSummary>(emptyCart);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = useCallback((message: string, tone: 'success' | 'error' = 'success') => {
    setToast({ message, tone });
    window.setTimeout(() => {
      setToast((curr) => (curr?.message === message ? null : curr));
    }, 3200);
  }, []);

  const refreshCart = useCallback(async () => {
    if (!isApproved) {
      setCart(emptyCart);
      return;
    }
    setLoading(true);
    try {
      const data = await apiRequest<CartSummary>('/api/cart');
      setCart(data);
    } catch {
      // Keep previous cart state silently on transient error
    } finally {
      setLoading(false);
    }
  }, [isApproved]);

  useEffect(() => {
    refreshCart();
  }, [refreshCart]);

  const addToCart = useCallback(
    async (product: Product, quantity?: number) => {
      const qty = quantity ?? Math.max(1, product.minOrderQty || 1);
      try {
        const data = await apiRequest<CartSummary>('/api/cart/items', {
          method: 'POST',
          body: JSON.stringify({ productId: product._id, quantity: qty }),
        });
        setCart(data);
        showToast(`Added ${qty} ${product.unit || 'pcs'} of ${product.name} to cart`);
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to add item', 'error');
        return false;
      }
    },
    [showToast]
  );

  const setCartItemQuantity = useCallback(
    async (product: Product, quantity: number, silent = false) => {
      const qty = Math.max(1, Math.floor(quantity));
      try {
        const data = await apiRequest<CartSummary>(`/api/cart/items/${product._id}`, {
          method: 'PATCH',
          body: JSON.stringify({ quantity: qty }),
        });
        setCart(data);
        if (!silent) {
          showToast(`Set ${qty} ${product.unit || 'pcs'} of ${product.name} in cart`);
        }
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to set quantity', 'error');
        return false;
      }
    },
    [showToast]
  );

  const updateCartItem = useCallback(
    async (productId: string, quantity: number) => {
      try {
        const data = await apiRequest<CartSummary>(`/api/cart/items/${productId}`, {
          method: 'PATCH',
          body: JSON.stringify({ quantity }),
        });
        setCart(data);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to update quantity', 'error');
      }
    },
    [showToast]
  );

  const removeCartItem = useCallback(
    async (productId: string) => {
      try {
        const data = await apiRequest<CartSummary>(`/api/cart/items/${productId}`, {
          method: 'DELETE',
        });
        setCart(data);
        showToast('Item removed from cart');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to remove item', 'error');
      }
    },
    [showToast]
  );

  const clearCart = useCallback(async () => {
    try {
      const data = await apiRequest<CartSummary>('/api/cart', { method: 'DELETE' });
      setCart(data);
    } catch {
      // ignore
    }
  }, []);

  return (
    <CartContext.Provider
      value={{
        cart,
        loading,
        toast,
        showToast,
        refreshCart,
        addToCart,
        setCartItemQuantity,
        updateCartItem,
        removeCartItem,
        clearCart,
      }}
    >
      {children}
      {toast && (
        <div
          className="toast-banner"
          style={{
            background: toast.tone === 'error' ? '#b91c1c' : '#0b1f3a',
          }}
        >
          {toast.message}
        </div>
      )}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
