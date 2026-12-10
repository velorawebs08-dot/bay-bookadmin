import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchAllBookings,
  fetchAllCars,
  fetchAllProfiles,
  fetchBayStates,
  fetchBays,
  fetchHelpRequests,
  fetchNotifications,
  fetchServices,
  fetchTimeSlots,
} from '../lib/api';
import { getTodayIST } from '../lib/formatters';
import { supabase } from '../lib/supabase';
import type {
  Bay,
  BayStateRow,
  Booking,
  Car,
  HelpRequest,
  NotificationItem,
  Profile,
  Service,
  TimeSlot,
} from '../types/database';

export interface AdminDataState {
  bookings: Booking[];
  profiles: Profile[];
  cars: Car[];
  services: Service[];
  bays: Bay[];
  timeSlots: TimeSlot[];
  notifications: NotificationItem[];
  helpRequests: HelpRequest[];
  bayStates: BayStateRow[];
  slotsDate: string;
  setSlotsDate: (date: string) => void;
  initialLoading: boolean;
  slotsLoading: boolean;
  error: string | null;
  refreshAll: () => Promise<void>;
  refreshBookingsAndSlots: (targetDate?: string) => Promise<void>;
  refreshNotifications: () => Promise<void>;
  refreshHelpRequests: () => Promise<void>;
  refreshServicesAndBays: () => Promise<void>;
}

export function useAdminData(enabled: boolean): AdminDataState {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [cars, setCars] = useState<Car[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [bays, setBays] = useState<Bay[]>([]);
  const [timeSlots, setTimeSlots] = useState<TimeSlot[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [helpRequests, setHelpRequests] = useState<HelpRequest[]>([]);
  const [bayStates, setBayStates] = useState<BayStateRow[]>([]);
  const [slotsDate, setSlotsDateState] = useState<string>(() => getTodayIST());
  const [initialLoading, setInitialLoading] = useState<boolean>(true);
  const [slotsLoading, setSlotsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const slotsDateRef = useRef(slotsDate);
  slotsDateRef.current = slotsDate;

  const hasLoadedOnceRef = useRef(false);

  const refreshAll = useCallback(async () => {
    if (!enabled) return;
    try {
      const [
        bookingsRes,
        profilesRes,
        carsRes,
        servicesRes,
        baysRes,
        timeSlotsRes,
        notificationsRes,
        helpRes,
        bayStatesRes,
      ] = await Promise.all([
        fetchAllBookings(),
        fetchAllProfiles(),
        fetchAllCars(),
        fetchServices(),
        fetchBays(),
        fetchTimeSlots(),
        fetchNotifications(),
        fetchHelpRequests(),
        fetchBayStates(slotsDateRef.current),
      ]);

      setBookings(bookingsRes);
      setProfiles(profilesRes);
      setCars(carsRes);
      setServices(servicesRes);
      setBays(baysRes);
      setTimeSlots(timeSlotsRes);
      setNotifications(notificationsRes);
      setHelpRequests(helpRes);
      setBayStates(bayStatesRes);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load garage data.');
    } finally {
      hasLoadedOnceRef.current = true;
      setInitialLoading(false);
    }
  }, [enabled]);

  const refreshBookingsAndSlots = useCallback(
    async (targetDate?: string) => {
      if (!enabled) return;
      const dateToFetch = targetDate ?? slotsDateRef.current;
      try {
        const [bookingsRes, bayStatesRes] = await Promise.all([
          fetchAllBookings(),
          fetchBayStates(dateToFetch),
        ]);
        setBookings(bookingsRes);
        if (dateToFetch === slotsDateRef.current) {
          setBayStates(bayStatesRes);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to refresh bookings.');
      }
    },
    [enabled]
  );

  const refreshNotifications = useCallback(async () => {
    if (!enabled) return;
    try {
      const res = await fetchNotifications();
      setNotifications(res);
    } catch {
      // Keep existing state on transient background errors
    }
  }, [enabled]);

  const refreshHelpRequests = useCallback(async () => {
    if (!enabled) return;
    try {
      const res = await fetchHelpRequests();
      setHelpRequests(res);
    } catch {
      // Keep existing state on transient background errors
    }
  }, [enabled]);

  const refreshServicesAndBays = useCallback(async () => {
    if (!enabled) return;
    try {
      const [servicesRes, baysRes, bayStatesRes] = await Promise.all([
        fetchServices(),
        fetchBays(),
        fetchBayStates(slotsDateRef.current),
      ]);
      setServices(servicesRes);
      setBays(baysRes);
      setBayStates(bayStatesRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to refresh configuration.');
    }
  }, [enabled]);

  const setSlotsDate = useCallback(
    (date: string) => {
      slotsDateRef.current = date;
      setSlotsDateState(date);
      if (!enabled) return;
      setSlotsLoading(true);
      fetchBayStates(date)
        .then((rows) => {
          if (slotsDateRef.current === date) {
            setBayStates(rows);
          }
        })
        .catch((err) => {
          setError(err instanceof Error ? err.message : 'Failed to load slot states.');
        })
        .finally(() => {
          setSlotsLoading(false);
        });
    },
    [enabled]
  );

  useEffect(() => {
    if (!enabled) {
      hasLoadedOnceRef.current = false;
      setInitialLoading(true);
      return;
    }

    refreshAll();
  }, [enabled, refreshAll]);

  // 30-second silent background refresh (never triggers full-screen loader)
  useEffect(() => {
    if (!enabled) return;
    const intervalId = window.setInterval(() => {
      refreshAll();
    }, 30000);
    return () => window.clearInterval(intervalId);
  }, [enabled, refreshAll]);

  // Supabase Realtime subscriptions on bookings, slot_signals, notifications, help_requests
  useEffect(() => {
    if (!enabled || !supabase) return;

    let bookingTimer: number | null = null;
    let notifTimer: number | null = null;
    let helpTimer: number | null = null;

    const scheduleBookingsRefresh = () => {
      if (bookingTimer !== null) window.clearTimeout(bookingTimer);
      bookingTimer = window.setTimeout(() => {
        refreshBookingsAndSlots();
        fetchAllCars().then(setCars).catch(() => {});
        fetchAllProfiles().then(setProfiles).catch(() => {});
      }, 150);
    };

    const scheduleNotifRefresh = () => {
      if (notifTimer !== null) window.clearTimeout(notifTimer);
      notifTimer = window.setTimeout(() => {
        refreshNotifications();
      }, 150);
    };

    const scheduleHelpRefresh = () => {
      if (helpTimer !== null) window.clearTimeout(helpTimer);
      helpTimer = window.setTimeout(() => {
        refreshHelpRequests();
      }, 150);
    };

    const channel = supabase
      .channel('baybook-admin-live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'bookings' },
        scheduleBookingsRefresh
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'slot_signals' },
        scheduleBookingsRefresh
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'bay_closures' },
        scheduleBookingsRefresh
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notifications' },
        scheduleNotifRefresh
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'help_requests' },
        scheduleHelpRefresh
      )
      .subscribe();

    return () => {
      if (bookingTimer !== null) window.clearTimeout(bookingTimer);
      if (notifTimer !== null) window.clearTimeout(notifTimer);
      if (helpTimer !== null) window.clearTimeout(helpTimer);
      supabase?.removeChannel(channel);
    };
  }, [enabled, refreshBookingsAndSlots, refreshHelpRequests, refreshNotifications]);

  return {
    bookings,
    profiles,
    cars,
    services,
    bays,
    timeSlots,
    notifications,
    helpRequests,
    bayStates,
    slotsDate,
    setSlotsDate,
    initialLoading,
    slotsLoading,
    error,
    refreshAll,
    refreshBookingsAndSlots,
    refreshNotifications,
    refreshHelpRequests,
    refreshServicesAndBays,
  };
}
