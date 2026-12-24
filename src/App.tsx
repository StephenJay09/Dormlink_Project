import { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './components/Toast';
import { Layout, NAV_ITEMS, type NavKey } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { DashboardPage } from './pages/DashboardPage';
import { UsersPage } from './pages/UsersPage';
import { ActivityLogPage } from './pages/ActivityLogPage';
import { RoomsPage } from './pages/RoomsPage';
import { ApplicationsPage } from './pages/ApplicationsPage';
import { OccupancyPage } from './pages/OccupancyPage';
import { BillingPage } from './pages/BillingPage';
import { MaintenancePage } from './pages/MaintenancePage';
import { VisitorsPage } from './pages/VisitorsPage';
import { AnnouncementsPage } from './pages/AnnouncementsPage';
import { ViolationsPage } from './pages/ViolationsPage';
import { ReportsPage } from './pages/ReportsPage';

function AppInner() {
  const { user, loading } = useAuth();
  const [activePage, setActivePage] = useState<NavKey>('dashboard');
  const [resetToken, setResetToken] = useState<string | null>(() => {
    if (window.location.pathname === '/reset-password') {
      return new URLSearchParams(window.location.search).get('token');
    }
    return null;
  });

  // Reset to dashboard if user switches role/account and current page isn't allowed (FR-10)
  useEffect(() => {
    if (!user) {
      setActivePage('dashboard');
      return;
    }
    const item = NAV_ITEMS.find((i) => i.key === activePage);
    if (!item || !item.roles.includes(user.role)) {
      setActivePage('dashboard');
    }
  }, [user, activePage]);

  if (resetToken) {
    return (
      <ResetPasswordPage
        token={resetToken}
        onDone={() => {
          setResetToken(null);
          window.history.replaceState({}, '', '/');
        }}
      />
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F8FB]">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-[#1E3A5F] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-medium text-slate-500">Loading DORMLINK...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <LoginPage
        onOpenReset={(token) => {
          setResetToken(token);
        }}
      />
    );
  }

  const renderPage = () => {
    // Double-check role permission before rendering (FR-10, FR-52)
    const allowed = NAV_ITEMS.find((i) => i.key === activePage)?.roles.includes(user.role);
    if (!allowed) return <DashboardPage onNavigate={setActivePage} />;

    switch (activePage) {
      case 'users':
        return <UsersPage />;
      case 'activity':
        return <ActivityLogPage />;
      case 'rooms':
        return <RoomsPage />;
      case 'applications':
        return <ApplicationsPage />;
      case 'occupancy':
        return <OccupancyPage />;
      case 'billing':
        return <BillingPage />;
      case 'maintenance':
        return <MaintenancePage />;
      case 'visitors':
        return <VisitorsPage />;
      case 'announcements':
        return <AnnouncementsPage />;
      case 'violations':
        return <ViolationsPage />;
      case 'reports':
        return <ReportsPage />;
      default:
        return <DashboardPage onNavigate={setActivePage} />;
    }
  };

  return (
    <Layout activePage={activePage} onNavigate={setActivePage}>
      {renderPage()}
    </Layout>
  );
}

export function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <AppInner />
      </AuthProvider>
    </ToastProvider>
  );
}

export default App;
