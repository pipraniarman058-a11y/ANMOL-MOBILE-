import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { API_BASE_URL, getTokens } from '../api/client';
import { useAuth } from './AuthContext';
import { Product } from '../types';

export type ProductSyncEvent =
  | { type: 'created'; product: Product }
  | { type: 'updated'; product: Product }
  | { type: 'deleted'; productId: string }
  | { type: 'cleared' };

type Listener = (event: ProductSyncEvent) => void;

interface SocketContextValue {
  connected: boolean;
  subscribeProducts: (listener: Listener) => () => void;
}

const SocketContext = createContext<SocketContextValue>({
  connected: false,
  subscribeProducts: () => () => undefined,
});

export function SocketProvider({ children }: { children: React.ReactNode }) {
  const { retailer } = useAuth();
  const [connected, setConnected] = useState(false);
  const listenersRef = useRef<Set<Listener>>(new Set());
  const socketRef = useRef<Socket | null>(null);

  const subscribeProducts = useCallback((listener: Listener) => {
    listenersRef.current.add(listener);
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function connect() {
      if (!retailer || retailer.status !== 'APPROVED') {
        socketRef.current?.disconnect();
        socketRef.current = null;
        setConnected(false);
        return;
      }

      const { accessToken } = await getTokens();
      if (cancelled || !accessToken) return;

      const socket = io(API_BASE_URL, {
        auth: { token: accessToken },
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionDelay: 2000,
      });

      socket.on('connect', () => setConnected(true));
      socket.on('disconnect', () => setConnected(false));

      socket.on('product:created', ({ product }: { product: Product }) => {
        listenersRef.current.forEach((fn) => fn({ type: 'created', product }));
      });
      socket.on('product:updated', ({ product }: { product: Product }) => {
        listenersRef.current.forEach((fn) => fn({ type: 'updated', product }));
      });
      socket.on('product:deleted', ({ productId }: { productId: string }) => {
        listenersRef.current.forEach((fn) => fn({ type: 'deleted', productId }));
      });
      socket.on('products:cleared', () => {
        listenersRef.current.forEach((fn) => fn({ type: 'cleared' }));
      });

      socketRef.current = socket;
    }

    connect();

    return () => {
      cancelled = true;
      socketRef.current?.disconnect();
      socketRef.current = null;
      setConnected(false);
    };
  }, [retailer?._id, retailer?.status]);

  return (
    <SocketContext.Provider value={{ connected, subscribeProducts }}>
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  return useContext(SocketContext);
}
