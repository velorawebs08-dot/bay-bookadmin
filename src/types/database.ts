export type BookingStatus =
  | 'booked'
  | 'confirmed'
  | 'arrived'
  | 'servicing'
  | 'washing'
  | 'ready'
  | 'completed'
  | 'cancelled';

export type BayStateValue = 'free' | 'on_hold' | 'booked' | 'in_service' | 'closed';

export type NotificationType = 'new_booking' | 'cancellation' | 'help';

export type AdminSection =
  | 'overview'
  | 'slots'
  | 'bookings'
  | 'analytics'
  | 'customers'
  | 'history'
  | 'alerts'
  | 'settings';

export interface Profile {
  id: string;
  full_name: string | null;
  email: string | null;
  mobile: string | null;
}

export interface Car {
  id: string;
  user_id: string | null;
  brand: string;
  model: string;
  reg_number: string;
  needs_verification?: boolean | null;
}

export interface Service {
  id: string;
  name: string;
  price_inr: number;
}

export interface Bay {
  id: number | string;
  is_active: boolean;
}

export interface TimeSlot {
  slot_time: string;
}

export interface BayClosure {
  bay_id: number | string;
  closure_date: string;
  slot_time: string;
}

export interface Booking {
  id: string;
  code: string;
  user_id: string | null;
  car_id: string | null;
  service_id: string | null;
  bay_id: number | string;
  booking_date: string;
  slot_time: string;
  price_inr: number | null;
  status: BookingStatus;
  cancel_reason: string | null;
  cancel_note: string | null;
  cancelled_via: string | null;
  cancelled_at: string | null;
  created_at: string;
  walkin_name: string | null;
  walkin_mobile: string | null;
  walkin_car: string | null;
  cars?: Car | null;
  profiles?: Profile | null;
  services?: Service | null;
}

export interface HelpRequest {
  id: string;
  booking_id: string;
  message: string;
  resolved: boolean;
  created_at: string;
}

export interface NotificationItem {
  id: string;
  type: NotificationType;
  booking_id: string | null;
  is_read: boolean;
  created_at: string;
}

export interface BookingHistoryEntry {
  id: string;
  booking_id: string;
  status: string;
  changed_at: string;
}

export interface BayStateRow {
  slot_time: string;
  bay_id: number | string;
  state: BayStateValue;
}
