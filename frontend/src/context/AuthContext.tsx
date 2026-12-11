import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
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
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [onlineUserIds, setOnlineUserIds] = useState<string[]>([]);
  const socketRef = useRef<Socket | null>(null);
  const bootstrapRequest = useRef<ReturnType<typeof apiRequest<{ user: User; accessToken: string }>> | null>(null);

  const connectSocket = useCallback((token: string | null) => {
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }
    if (!token) {
      setOnlineUserIds([]);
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

  useEffect(() => {
    let active = true;
    bootstrapRequest.current ??= apiRequest<{ user: User; accessToken: string }>('/auth/refresh', {
      method: 'POST',
      skipAuthRefresh: true,
    });

    void bootstrapRequest.current
      .then(({ data }) => {
        if (!active) return;
        setAccessToken(data.accessToken);
        setUser(data.user);
        connectSocket(data.accessToken);
      })
      .catch(() => {
        if (!active) return;
        setAccessToken(null);
        setUser(null);
        connectSocket(null);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
      socketRef.current?.disconnect();
    };
  }, [connectSocket]);

  const login = async (email: string, password: string) => {
    const { data } = await apiRequest<{ user: User; accessToken: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
      skipAuthRefresh: true,
    });
    queryClient.clear();
    setAccessToken(data.accessToken);
    setUser(data.user);
    connectSocket(data.accessToken);
    return data.user;
  };

  const logout = async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST', skipAuthRefresh: true });
    } finally {
      queryClient.clear();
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
