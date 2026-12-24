import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api } from '../api';
import type { NotificationItem, User } from '../types';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  notifications: NotificationItem[];
  unreadCount: number;
  refreshUser: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  login: (username: string, password: string) => Promise<User>;
  register: (payload: {
    student_id_number: string;
    full_name: string;
    email: string;
    username?: string;
    phone?: string;
    password: string;
  }) => Promise<User>;
  logout: () => Promise<void>;
  markNotificationRead: (id: number) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const refreshNotifications = useCallback(async () => {
    try {
      const data = await api<{ notifications: NotificationItem[]; unread_count: number }>(
        '/api/campus/notifications'
      );
      setNotifications(data.notifications);
      setUnreadCount(data.unread_count);
    } catch {
      // ignore if unauthenticated
    }
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const data = await api<{ user: User }>('/api/auth/me');
      setUser(data.user);
      await refreshNotifications();
    } catch {
      setUser(null);
      setNotifications([]);
      setUnreadCount(0);
    } finally {
      setLoading(false);
    }
  }, [refreshNotifications]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (username: string, password: string) => {
    const data = await api<{ user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    setUser(data.user);
    await refreshNotifications();
    return data.user;
  };

  const register = async (payload: {
    student_id_number: string;
    full_name: string;
    email: string;
    username?: string;
    phone?: string;
    password: string;
  }) => {
    const data = await api<{ user: User }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setUser(data.user);
    await refreshNotifications();
    return data.user;
  };

  const logout = async () => {
    try {
      await api('/api/auth/logout', { method: 'POST' });
    } finally {
      setUser(null);
      setNotifications([]);
      setUnreadCount(0);
    }
  };

  const markNotificationRead = async (id: number) => {
    await api(`/api/campus/notifications/${id}/read`, { method: 'PATCH' });
    await refreshNotifications();
  };

  const markAllNotificationsRead = async () => {
    await api('/api/campus/notifications/read-all', { method: 'POST' });
    await refreshNotifications();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        notifications,
        unreadCount,
        refreshUser,
        refreshNotifications,
        login,
        register,
        logout,
        markNotificationRead,
        markAllNotificationsRead,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
