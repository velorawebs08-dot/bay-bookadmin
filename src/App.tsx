import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  CalendarClock,
  ClipboardList,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { AlertsSection } from './components/AlertsSection';
import { AnalyticsSection } from './components/AnalyticsSection';
import { BookingDetailsDrawer } from './components/BookingDetailsDrawer';
import { BookingsSection } from './components/BookingsSection';
import { CustomersSection } from './components/CustomersSection';
import { GarageSlotsSection } from './components/GarageSlotsSection';
import { HistorySection } from './components/HistorySection';
import { LOGO_URL, LoginScreen } from './components/LoginScreen';
import { OverviewSection } from './components/OverviewSection';
import { SettingsSection } from './components/SettingsSection';
import { RoleProvider, type UserRole } from './context/RoleContext';
import { useAdminData } from './hooks/useAdminData';
import { registerViewer } from './lib/api';
import { formatDateDisplay, getTodayIST } from './lib/formatters';
import { getSupabase, isSupabaseConfigured, supabase } from './lib/supabase';
import type { AdminSection, Booking } from './types/database';

interface NavItem {
  id: AdminSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'slots', label: 'Garage Slots', icon: CalendarClock },
  { id: 'bookings', label: 'Bookings', icon: ClipboardList },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'history', label: 'History', icon: History },
  { id: 'alerts', label: 'Alerts', icon: Bell },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const [authChecking, setAuthChecking] = useState<boolean>(isSupabaseConfigured);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [role, setRole] = useState<UserRole>('viewer');
  const [adminUserId, setAdminUserId] = useState<string | null>(null);
  const [adminEmail, setAdminEmail] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [section, setSection] = useState<AdminSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);
  const [manualRefreshing, setManualRefreshing] = useState(false);

  const registeredViewerForUserRef = useRef<string | null>(null);

  const verifyCurrentSession = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      setAuthChecking(false);
      setIsAuthenticated(false);
      return;
    }

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const user = sessionData.session?.user ?? null;

      if (!user) {
        setIsAuthenticated(false);
        setRole('viewer');
        setAdminUserId(null);
        setAdminEmail(null);
        registeredViewerForUserRef.current = null;
        return;
      }

      const { data: isAdmin, error: rpcError } = await supabase.rpc('is_admin');
      if (!rpcError && isAdmin === true) {
        setRole('owner');
      } else {
        if (registeredViewerForUserRef.current !== user.id) {
          registeredViewerForUserRef.current = user.id;
          try {
            await registerViewer();
          } catch {
            // Viewer proceeds into read-only mode even if already registered
          }
        }
        setRole('viewer');
      }

      setAuthError(null);
      setAdminUserId(user.id);
      setAdminEmail(user.email ?? null);
      setIsAuthenticated(true);
      setSection('overview');
    } catch {
      setIsAuthenticated(false);
    } finally {
      setAuthChecking(false);
    }
  }, []);

  useEffect(() => {
    verifyCurrentSession();

    if (!isSupabaseConfigured || !supabase) return;
    const { data: subscription } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        setIsAuthenticated(false);
        setRole('viewer');
        setAdminUserId(null);
        setAdminEmail(null);
        setSelectedBookingId(null);
        registeredViewerForUserRef.current = null;
      }
    });

    return () => {
      subscription.subscription.unsubscribe();
    };
  }, [verifyCurrentSession]);

  const adminData = useAdminData(isAuthenticated);

  const selectedBooking = useMemo<Booking | null>(() => {
    if (!selectedBookingId) return null;
    return adminData.bookings.find((b) => b.id === selectedBookingId) ?? null;
  }, [adminData.bookings, selectedBookingId]);

  const adminProfile = useMemo(() => {
    if (!adminUserId && !adminEmail) return null;
    return (
      adminData.profiles.find(
        (p) =>
          (adminUserId && p.id === adminUserId) ||
          (adminEmail && p.email?.toLowerCase() === adminEmail.toLowerCase())
      ) ?? null
    );
  }, [adminData.profiles, adminEmail, adminUserId]);

  const unreadAlertsCount = useMemo(() => {
    const unreadNotifs = adminData.notifications.filter((n) => !n.is_read).length;
    const openHelp = adminData.helpRequests.filter((h) => !h.resolved).length;
    return unreadNotifs + openHelp;
  }, [adminData.helpRequests, adminData.notifications]);

  const handleSignOut = async () => {
    if (!supabase) return;
    await getSupabase().auth.signOut();
    setIsAuthenticated(false);
    setRole('viewer');
    setAdminUserId(null);
    setAdminEmail(null);
    setSelectedBookingId(null);
    setAuthError(null);
    registeredViewerForUserRef.current = null;
  };

  const handleManualRefresh = async () => {
    setManualRefreshing(true);
    try {
      await adminData.refreshAll();
    } finally {
      setManualRefreshing(false);
    }
  };

  const handleSelectNav = (next: AdminSection) => {
    setSection(next);
    setMobileMenuOpen(false);
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-[#F5F7FD] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <img
            src={LOGO_URL}
            alt="BayBook Admin"
            referrerPolicy="no-referrer"
            className="w-10 h-10 rounded-lg object-contain border border-[#E3E7F2] bg-white"
          />
          <p className="text-xs text-[#141A3C]/65">Checking session...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <LoginScreen
        externalError={authError}
        onAuthenticated={verifyCurrentSession}
      />
    );
  }

  const activeNav = NAV_ITEMS.find((item) => item.id === section) ?? NAV_ITEMS[0];
  const todayIST = getTodayIST();

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-white">
      <div className="px-5 py-4 border-b border-[#E3E7F2] flex items-center gap-3">
        <img
          src={LOGO_URL}
          alt="BayBook Admin"
          referrerPolicy="no-referrer"
          className="w-9 h-9 rounded-lg object-contain border border-[#E3E7F2] bg-white shrink-0"
        />
        <span className="font-heading text-base font-semibold text-[#141A3C] whitespace-nowrap">
          BayBook Admin
        </span>
      </div>

      <nav aria-label="Primary navigation" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectNav(item.id)}
              className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#4166E0] text-white'
                  : 'text-[#141A3C]/75 hover:bg-[#F5F7FD] hover:text-[#141A3C]'
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active ? 'text-white' : 'text-[#141A3C]/55'
                  }`}
                />
                <span>{item.label}</span>
              </span>
              {item.id === 'alerts' && unreadAlertsCount > 0 && (
                <span
                  className={`px-1.5 py-0.5 text-[11px] font-semibold rounded-md tabular-nums ${
                    active
                      ? 'bg-white text-[#4166E0]'
                      : 'bg-[#EFF3FF] text-[#4166E0]'
                  }`}
                >
                  {unreadAlertsCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-[#E3E7F2]">
        <div className="px-3 py-2 mb-1">
          <p className="text-xs font-medium text-[#141A3C] truncate">
            {role === 'viewer'
              ? 'Demo Viewer'
              : adminProfile?.full_name || 'Administrator'}
          </p>
          <p className="text-[11px] text-[#141A3C]/55 truncate">{adminEmail}</p>
        </div>
        <button
          type="button"
          onClick={handleSignOut}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium text-[#141A3C]/75 hover:bg-rose-50 hover:text-rose-700 transition-colors cursor-pointer whitespace-nowrap"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Log out</span>
        </button>
      </div>
    </div>
  );

  return (
    <RoleProvider role={role}>
      <div className="min-h-screen bg-[#F5F7FD] flex">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block w-64 shrink-0 border-r border-[#E3E7F2] bg-white sticky top-0 h-screen">
          {renderSidebarContent()}
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-50 flex lg:hidden bg-[#141A3C]/35"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
          >
            <aside className="w-72 max-w-[85vw] h-full border-r border-[#E3E7F2] bg-white relative">
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setMobileMenuOpen(false)}
                className="absolute top-3.5 right-3 p-2 rounded-lg text-[#141A3C]/65 hover:bg-[#F5F7FD] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
              {renderSidebarContent()}
            </aside>
            <div className="flex-1" onClick={() => setMobileMenuOpen(false)} />
          </div>
        )}

        {/* Main Content */}
        <div className="flex-1 min-w-0 flex flex-col">
          {role === 'viewer' && (
            <div className="bg-[#EFF3FF] border-b border-[#D6E0FA] px-4 sm:px-6 lg:px-8 py-2 text-xs font-medium text-[#4166E0]">
              Demo view. Read only.
            </div>
          )}
          <header className="bg-white border-b border-[#E3E7F2] px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#141A3C] hover:bg-[#F5F7FD] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-heading text-lg font-semibold text-[#141A3C] truncate">
                {activeNav.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-xs text-[#141A3C]/60 tabular-nums whitespace-nowrap">
              {formatDateDisplay(todayIST)} · IST
            </span>
            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={manualRefreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E3E7F2] bg-white hover:bg-[#F5F7FD] text-xs font-medium text-[#141A3C] transition-colors cursor-pointer whitespace-nowrap"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-[#4166E0] ${
                  manualRefreshing ? 'animate-spin' : ''
                }`}
              />
              Refresh
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6">
          {adminData.error && (
            <div className="mb-6 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center justify-between gap-3">
              <span>{adminData.error}</span>
              <button
                type="button"
                onClick={handleManualRefresh}
                className="font-medium underline cursor-pointer shrink-0"
              >
                Retry
              </button>
            </div>
          )}

          {adminData.initialLoading ? (
            <div className="space-y-6">
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-24 rounded-xl bg-white border border-[#E3E7F2] animate-pulse"
                  />
                ))}
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="h-72 rounded-xl bg-white border border-[#E3E7F2] animate-pulse" />
                <div className="h-72 rounded-xl bg-white border border-[#E3E7F2] animate-pulse" />
              </div>
            </div>
          ) : (
            <>
              {section === 'overview' && (
                <OverviewSection
                  bookings={adminData.bookings}
                  bays={adminData.bays}
                  timeSlots={adminData.timeSlots}
                  helpRequests={adminData.helpRequests}
                  onSelectBooking={(b) => setSelectedBookingId(b.id)}
                  onRefreshHelp={adminData.refreshHelpRequests}
                />
              )}

              {section === 'slots' && (
                <GarageSlotsSection
                  selectedDate={adminData.slotsDate}
                  onChangeDate={adminData.setSlotsDate}
                  bays={adminData.bays}
                  timeSlots={adminData.timeSlots}
                  bayStates={adminData.bayStates}
                  bookings={adminData.bookings}
                  slotsLoading={adminData.slotsLoading}
                  onRefreshSlots={() => adminData.refreshBookingsAndSlots()}
                  onSelectBooking={(b) => setSelectedBookingId(b.id)}
                />
              )}

              {section === 'bookings' && (
                <BookingsSection
                  bookings={adminData.bookings}
                  onSelectBooking={(b) => setSelectedBookingId(b.id)}
                />
              )}

              {section === 'analytics' && (
                <AnalyticsSection bookings={adminData.bookings} />
              )}

              {section === 'customers' && (
                <CustomersSection
                  profiles={adminData.profiles}
                  cars={adminData.cars}
                  bookings={adminData.bookings}
                  onSelectBooking={(b) => setSelectedBookingId(b.id)}
                />
              )}

              {section === 'history' && (
                <HistorySection
                  bookings={adminData.bookings}
                  services={adminData.services}
                  onSelectBooking={(b) => setSelectedBookingId(b.id)}
                />
              )}

              {section === 'alerts' && (
                <AlertsSection
                  notifications={adminData.notifications}
                  helpRequests={adminData.helpRequests}
                  bookings={adminData.bookings}
                  onSelectBooking={(b) => setSelectedBookingId(b.id)}
                  onRefreshNotifications={adminData.refreshNotifications}
                  onRefreshHelp={adminData.refreshHelpRequests}
                />
              )}

              {section === 'settings' && (
                <SettingsSection
                  services={adminData.services}
                  bays={adminData.bays}
                  adminEmail={adminEmail}
                  adminProfile={adminProfile}
                  onRefreshConfig={adminData.refreshServicesAndBays}
                  onSignOut={handleSignOut}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Booking Details Drawer */}
      <BookingDetailsDrawer
        booking={selectedBooking}
        onClose={() => setSelectedBookingId(null)}
        onStatusUpdated={() => adminData.refreshBookingsAndSlots()}
      />
      </div>
    </RoleProvider>
  );
}
