import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { apiRequest, setAccessToken } from '@/lib/api';
import type { User } from '@/types';

interface AuthContextValue {
  user: User | null;
  isLoading: boolean;
  socket: Socket | null;
  onlineUserIds: string[];
  login: (email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || window.location.origin;

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [onlineUserIds, setOnlineUserIds] = useState<string[]>([]);
  const socketRef = useRef<Socket | null>(null);

  const connectSocket = useCallback((token: string | null) => {
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }
    if (!token) {
      setSocket(null);
      return;
    }
    const s = io(SOCKET_URL, {
      auth: { token },
      withCredentials: true,
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1500,
    });
    s.on('presence:update', (payload: { onlineUserIds: string[] }) => {
      setOnlineUserIds(payload.onlineUserIds || []);
    });
    socketRef.current = s;
    setSocket(s);
  }, []);

  const bootstrap = useCallback(async () => {
    try {
      const { data } = await apiRequest<{ user: User; accessToken: string }>('/auth/refresh', {
        method: 'POST',
        skipAuthRefresh: true,
      });
      setAccessToken(data.accessToken);
      setUser(data.user);
      connectSocket(data.accessToken);
    } catch {
      setAccessToken(null);
      setUser(null);
      connectSocket(null);
    } finally {
      setIsLoading(false);
    }
  }, [connectSocket]);

  useEffect(() => {
    bootstrap();
    return () => {
      socketRef.current?.disconnect();
    };
  }, [bootstrap]);

  const login = async (email: string, password: string) => {
    const { data } = await apiRequest<{ user: User; accessToken: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
      skipAuthRefresh: true,
    });
    setAccessToken(data.accessToken);
    setUser(data.user);
    connectSocket(data.accessToken);
    return data.user;
  };

  const logout = async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST', skipAuthRefresh: true });
    } finally {
      setAccessToken(null);
      setUser(null);
      connectSocket(null);
    }
  };

  const refreshUser = async () => {
    const { data } = await apiRequest<{ user: User }>('/auth/me');
    setUser(data.user);
  };

  return (
    <AuthContext.Provider value={{ user, isLoading, socket, onlineUserIds, login, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
