import { getSupabase } from './supabase';
import type {
  Bay,
  BayStateRow,
  Booking,
  BookingHistoryEntry,
  BookingStatus,
  Car,
  HelpRequest,
  NotificationItem,
  Profile,
  Service,
  TimeSlot,
} from '../types/database';

const PAGE_SIZE = 1000;

function unwrapRelation<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

export async function fetchAllBookings(): Promise<Booking[]> {
  const sb = getSupabase();
  const all: Booking[] = [];
  let from = 0;

  while (true) {
    const { data, error } = await sb
      .from('bookings')
      .select(
        `
        id,
        code,
        user_id,
        car_id,
        service_id,
        bay_id,
        booking_date,
        slot_time,
        price_inr,
        status,
        cancel_reason,
        cancel_note,
        cancelled_via,
        cancelled_at,
        created_at,
        walkin_name,
        walkin_mobile,
        walkin_car,
        cars ( id, user_id, brand, model, reg_number, needs_verification ),
        profiles ( id, full_name, email, mobile ),
        services ( id, name, price_inr )
      `
      )
      .order('booking_date', { ascending: false })
      .order('slot_time', { ascending: false })
      .order('id', { ascending: true })
      .range(from, from + PAGE_SIZE - 1);

    if (error) throw error;
    const rows = (data ?? []) as Array<Record<string, unknown>>;
    for (const row of rows) {
      all.push({
        ...(row as unknown as Booking),
        cars: unwrapRelation(row.cars as Car | Car[] | null),
        profiles: unwrapRelation(row.profiles as Profile | Profile[] | null),
        services: unwrapRelation(row.services as Service | Service[] | null),
      });
    }

    if (rows.length < PAGE_SIZE) {
      break;
    }
    from += PAGE_SIZE;
  }

  return all;
}

export async function fetchAllProfiles(): Promise<Profile[]> {
  const sb = getSupabase();
  const all: Profile[] = [];
  let from = 0;

  while (true) {
    const { data, error } = await sb
      .from('profiles')
      .select('id, full_name, email, mobile')
      .order('id', { ascending: true })
      .range(from, from + PAGE_SIZE - 1);

    if (error) throw error;
    const rows = (data ?? []) as Profile[];
    all.push(...rows);
    if (rows.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }

  return all;
}

export async function fetchAllCars(): Promise<Car[]> {
  const sb = getSupabase();
  const all: Car[] = [];
  let from = 0;

  while (true) {
    const { data, error } = await sb
      .from('cars')
      .select('id, user_id, brand, model, reg_number, needs_verification')
      .order('id', { ascending: true })
      .range(from, from + PAGE_SIZE - 1);

    if (error) throw error;
    const rows = (data ?? []) as Car[];
    all.push(...rows);
    if (rows.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }

  return all;
}

export async function fetchServices(): Promise<Service[]> {
  const sb = getSupabase();
  const { data, error } = await sb
    .from('services')
    .select('id, name, price_inr')
    .order('name', { ascending: true });
  if (error) throw error;
  return (data ?? []) as Service[];
}

export async function fetchBays(): Promise<Bay[]> {
  const sb = getSupabase();
  const { data, error } = await sb
    .from('bays')
    .select('id, is_active')
    .order('id', { ascending: true });
  if (error) throw error;
  return (data ?? []) as Bay[];
}

export async function fetchTimeSlots(): Promise<TimeSlot[]> {
  const sb = getSupabase();
  const { data, error } = await sb
    .from('time_slots')
    .select('slot_time')
    .order('slot_time', { ascending: true });
  if (error) throw error;
  return (data ?? []) as TimeSlot[];
}

export async function fetchNotifications(): Promise<NotificationItem[]> {
  const sb = getSupabase();
  const { data, error } = await sb
    .from('notifications')
    .select('id, type, booking_id, is_read, created_at')
    .order('created_at', { ascending: false })
    .limit(500);
  if (error) throw error;
  return (data ?? []) as NotificationItem[];
}

export async function fetchHelpRequests(): Promise<HelpRequest[]> {
  const sb = getSupabase();
  const { data, error } = await sb
    .from('help_requests')
    .select('id, booking_id, message, resolved, created_at')
    .order('created_at', { ascending: false })
    .limit(500);
  if (error) throw error;
  return (data ?? []) as HelpRequest[];
}

export async function fetchBookingHistory(bookingId: string): Promise<BookingHistoryEntry[]> {
  const sb = getSupabase();
  const { data, error } = await sb
    .from('booking_history')
    .select('id, booking_id, status, changed_at')
    .eq('booking_id', bookingId)
    .order('changed_at', { ascending: true });
  if (error) throw error;
  return (data ?? []) as BookingHistoryEntry[];
}

export async function fetchBayStates(date: string): Promise<BayStateRow[]> {
  const sb = getSupabase();
  const { data, error } = await sb.rpc('get_bay_states', { p_date: date });
  if (error) throw error;
  return (data ?? []) as BayStateRow[];
}

export async function adminSetClosure(params: {
  bayId: number | string;
  date: string;
  slotTime: string;
  closed: boolean;
}): Promise<void> {
  const sb = getSupabase();
  const { error } = await sb.rpc('admin_set_closure', {
    p_bay: params.bayId,
    p_date: params.date,
    p_time: params.slotTime,
    p_closed: params.closed,
  });
  if (error) throw error;
}

export async function adminSetStatus(params: {
  bookingId: string;
  status: BookingStatus;
  price?: number | null;
}): Promise<void> {
  const sb = getSupabase();
  const { error } = await sb.rpc('admin_set_status', {
    p_booking: params.bookingId,
    p_status: params.status,
    p_price: params.price ?? null,
  });
  if (error) throw error;
}

export async function adminMarkRead(): Promise<void> {
  const sb = getSupabase();
  const { error } = await sb.rpc('admin_mark_read');
  if (error) throw error;
}

export async function adminResolveHelp(helpId: string): Promise<void> {
  const sb = getSupabase();
  const { error } = await sb.rpc('admin_resolve_help', { p_help: helpId });
  if (error) throw error;
}

export async function adminUpdatePrice(serviceId: string, price: number): Promise<void> {
  const sb = getSupabase();
  const { error } = await sb.rpc('admin_update_price', {
    p_service: serviceId,
    p_price: price,
  });
  if (error) throw error;
}

export async function adminSetBayActive(bayId: number | string, active: boolean): Promise<void> {
  const sb = getSupabase();
  const { error } = await sb.rpc('admin_set_bay_active', {
    p_bay: bayId,
    p_active: active,
  });
  if (error) throw error;
}

export async function registerViewer(): Promise<void> {
  const sb = getSupabase();
  const { error } = await sb.rpc('register_viewer');
  if (error) throw error;
}
