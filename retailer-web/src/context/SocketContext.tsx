import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { getApiBase, getStoredTokens } from '../api/client';
import { useAuth } from './AuthContext';
import { Category, Product } from '../types';

export type SyncEvent =
  | { type: 'product:created'; product: Product }
  | { type: 'product:updated'; product: Product }
  | { type: 'product:deleted'; productId: string }
  | { type: 'products:cleared' }
  | { type: 'category:updated'; category: Category }
  | { type: 'scheme:updated' };

type Listener = (event: SyncEvent) => void;

interface SocketContextValue {
  connected: boolean;
  subscribe: (listener: Listener) => () => void;
}

const SocketContext = createContext<SocketContextValue>({
  connected: false,
  subscribe: () => () => undefined,
});

export function SocketProvider({ children }: { children: React.ReactNode }) {
  const { retailer } = useAuth();
  const [connected, setConnected] = useState(false);
  const listenersRef = useRef<Set<Listener>>(new Set());
  const socketRef = useRef<Socket | null>(null);

  const subscribe = useCallback((listener: Listener) => {
    listenersRef.current.add(listener);
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  useEffect(() => {
    if (!retailer || retailer.status !== 'APPROVED') {
      socketRef.current?.disconnect();
      socketRef.current = null;
      setConnected(false);
      return;
    }

    const { accessToken } = getStoredTokens();
    if (!accessToken) return;

    const base = getApiBase() || window.location.origin;
    const socket = io(base, {
      auth: { token: accessToken },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 2000,
    });

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));

    socket.on('product:created', ({ product }: { product: Product }) => {
      listenersRef.current.forEach((fn) => fn({ type: 'product:created', product }));
    });
    socket.on('product:updated', ({ product }: { product: Product }) => {
      listenersRef.current.forEach((fn) => fn({ type: 'product:updated', product }));
    });
    socket.on('product:deleted', ({ productId }: { productId: string }) => {
      listenersRef.current.forEach((fn) => fn({ type: 'product:deleted', productId }));
    });
    socket.on('products:cleared', () => {
      listenersRef.current.forEach((fn) => fn({ type: 'products:cleared' }));
    });
    socket.on('category:updated', ({ category }: { category: Category }) => {
      listenersRef.current.forEach((fn) => fn({ type: 'category:updated', category }));
    });
    socket.on('scheme:updated', () => {
      listenersRef.current.forEach((fn) => fn({ type: 'scheme:updated' }));
    });

    socketRef.current = socket;

    return () => {
      socket.disconnect();
      socketRef.current = null;
      setConnected(false);
    };
  }, [retailer?._id, retailer?.status]);

  return (
    <SocketContext.Provider value={{ connected, subscribe }}>
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  return useContext(SocketContext);
}
