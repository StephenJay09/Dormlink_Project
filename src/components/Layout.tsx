import React, { useState, useRef, useEffect } from 'react';
import {
  LayoutDashboard,
  Users,
  ShieldAlert,
  BedDouble,
  FileText,
  DoorOpen,
  Receipt,
  Wrench,
  UserCheck,
  Megaphone,
  BarChart3,
  History,
  Bell,
  LogOut,
  Menu,
  X,
  Building2,
  CheckCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { StatusBadge } from './StatusBadge';
import { formatDateTime } from '../api';
import type { UserRole } from '../types';

export type NavKey =
  | 'dashboard'
  | 'users'
  | 'activity'
  | 'rooms'
  | 'applications'
  | 'occupancy'
  | 'billing'
  | 'maintenance'
  | 'visitors'
  | 'announcements'
  | 'violations'
  | 'reports';

interface NavItem {
  key: NavKey;
  label: string;
  icon: React.FC<{ className?: string }>;
  roles: UserRole[];
}

// FR-10: Display ONLY pages permitted for the logged-in user's role
export const NAV_ITEMS: NavItem[] = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['admin', 'manager', 'student', 'maintenance'] },
  { key: 'users', label: 'User Accounts', icon: Users, roles: ['admin'] },
  { key: 'rooms', label: 'Rooms & Dorms', icon: BedDouble, roles: ['admin', 'manager', 'student'] },
  { key: 'applications', label: 'Applications', icon: FileText, roles: ['admin', 'manager', 'student'] },
  { key: 'occupancy', label: 'Occupancy', icon: DoorOpen, roles: ['admin', 'manager', 'student'] },
  { key: 'billing', label: 'Billing & Payments', icon: Receipt, roles: ['admin', 'manager', 'student'] },
  { key: 'maintenance', label: 'Maintenance', icon: Wrench, roles: ['admin', 'manager', 'student', 'maintenance'] },
  { key: 'visitors', label: 'Visitor Log', icon: UserCheck, roles: ['admin', 'manager'] },
  { key: 'announcements', label: 'Announcements', icon: Megaphone, roles: ['admin', 'manager', 'student', 'maintenance'] },
  { key: 'violations', label: 'Rule Violations', icon: ShieldAlert, roles: ['admin', 'manager', 'student'] },
  { key: 'reports', label: 'Reports', icon: BarChart3, roles: ['admin', 'manager'] },
  { key: 'activity', label: 'Activity Logs', icon: History, roles: ['admin'] },
];

export function Layout({
  activePage,
  onNavigate,
  children,
}: {
  activePage: NavKey;
  onNavigate: (page: NavKey) => void;
  children: React.ReactNode;
}) {
  const { user, logout, notifications, unreadCount, markNotificationRead, markAllNotificationsRead } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  if (!user) return null;

  const allowedItems = NAV_ITEMS.filter((item) => item.roles.includes(user.role));
  const currentTitle = allowedItems.find((i) => i.key === activePage)?.label ?? 'Dashboard';

  const handleNav = (key: NavKey) => {
    onNavigate(key);
    setSidebarOpen(false);
  };

  const SidebarContent = (
    <div className="flex flex-col h-full bg-[#10243D] text-slate-200 w-64">
      <div className="px-5 py-5 flex items-center gap-3 border-b border-white/10">
        <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center">
          <Building2 className="w-5 h-5 text-emerald-300" />
        </div>
        <div>
          <p className="text-base font-extrabold tracking-tight text-white font-display leading-none">
            DORMLINK
          </p>
          <p className="text-[11px] text-slate-400 mt-1">Housing Portal</p>
        </div>
        <button
          onClick={() => setSidebarOpen(false)}
          className="ml-auto lg:hidden p-1 rounded hover:bg-white/10 text-slate-300"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-1">
        {allowedItems.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.key;
          return (
            <button
              key={item.key}
              onClick={() => handleNav(item.key)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors text-left ${
                active
                  ? 'bg-white/12 text-white shadow-sm'
                  : 'text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-emerald-300' : 'text-slate-400'}`} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-white/10 bg-[#0c1c31]">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-9 h-9 rounded-full bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-200 text-sm font-bold shrink-0">
            {user.full_name.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white truncate">{user.full_name}</p>
            <p className="text-[11px] text-slate-400 truncate">@{user.username}</p>
          </div>
        </div>
        <button
          onClick={logout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-white/8 hover:bg-rose-500/20 hover:text-rose-200 text-slate-200 text-xs font-semibold transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" /> Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F6F8FB]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block fixed inset-y-0 left-0 z-30 no-print">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/60" onClick={() => setSidebarOpen(false)} />
          <div className="relative z-10 h-full">{SidebarContent}</div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-16 bg-white/95 backdrop-blur border-b border-slate-200/80 px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg hover:bg-slate-100 text-slate-600"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-lg font-bold text-slate-900 truncate font-display">{currentTitle}</h1>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:block">
              <StatusBadge value={user.role} />
            </div>

            {/* Notification Bell (FR-24, FR-42) */}
            <div className="relative" ref={notifRef}>
              <button
                onClick={() => setNotifOpen((v) => !v)}
                className="relative p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition-colors"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden z-40">
                  <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                    <p className="text-sm font-bold text-slate-900">Notifications</p>
                    {unreadCount > 0 && (
                      <button
                        onClick={markAllNotificationsRead}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#1E3A5F] hover:underline"
                      >
                        <CheckCheck className="w-3.5 h-3.5" /> Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <p className="p-6 text-center text-xs text-slate-500">No notifications yet.</p>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          onClick={async () => {
                            if (!n.is_read) await markNotificationRead(n.id);
                            if (n.link) {
                              const key = n.link.replace('/', '') as NavKey;
                              if (allowedItems.some((i) => i.key === key)) {
                                onNavigate(key);
                              }
                            }
                            setNotifOpen(false);
                          }}
                          className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors ${
                            !n.is_read ? 'bg-sky-50/60' : ''
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-semibold text-slate-900">{n.title}</p>
                            {!n.is_read && <span className="w-2 h-2 rounded-full bg-sky-500 mt-1 shrink-0" />}
                          </div>
                          <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{n.message}</p>
                          <p className="text-[10px] text-slate-400 mt-1">{formatDateTime(n.created_at)}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
