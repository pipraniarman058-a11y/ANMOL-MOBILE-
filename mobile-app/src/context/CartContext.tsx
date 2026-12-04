import React, { createContext, useContext, useState } from 'react';
import { apiRequest } from '../api/client';
import { CartSummary } from '../types';

const emptyCart: CartSummary = {
  items: [],
  subtotal: 0,
  gstAmount: 0,
  shippingFee: 0,
  totalAmount: 0,
  totalUnits: 0,
  freeShippingThreshold: 5000,
  hasIssues: false,
};

interface CartContextValue {
  cart: CartSummary;
  loading: boolean;
  fetchCart: () => Promise<void>;
  addToCart: (productId: string, quantity: number) => Promise<void>;
  updateQuantity: (productId: string, quantity: number) => Promise<void>;
  removeItem: (productId: string) => Promise<void>;
  clearCart: () => Promise<void>;
  resetLocalCart: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [cart, setCart] = useState<CartSummary>(emptyCart);
  const [loading, setLoading] = useState(false);

  async function fetchCart() {
    setLoading(true);
    try {
      const data = await apiRequest<CartSummary>('/api/cart');
      setCart(data);
    } finally {
      setLoading(false);
    }
  }

  async function addToCart(productId: string, quantity: number) {
    const data = await apiRequest<CartSummary>('/api/cart/items', {
      method: 'POST',
      body: JSON.stringify({ productId, quantity }),
    });
    setCart(data);
  }

  async function updateQuantity(productId: string, quantity: number) {
    const data = await apiRequest<CartSummary>(`/api/cart/items/${productId}`, {
      method: 'PATCH',
      body: JSON.stringify({ quantity }),
    });
    setCart(data);
  }

  async function removeItem(productId: string) {
    const data = await apiRequest<CartSummary>(`/api/cart/items/${productId}`, {
      method: 'DELETE',
    });
    setCart(data);
  }

  async function clearCart() {
    const data = await apiRequest<CartSummary>('/api/cart', { method: 'DELETE' });
    setCart(data);
  }

  function resetLocalCart() {
    setCart(emptyCart);
  }

  return (
    <CartContext.Provider
      value={{
        cart,
        loading,
        fetchCart,
        addToCart,
        updateQuantity,
        removeItem,
        clearCart,
        resetLocalCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
