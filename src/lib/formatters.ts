import type { Booking, BookingStatus } from '../types/database';

const IST_TIMEZONE = 'Asia/Kolkata';

export function getTodayIST(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function addDaysIST(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const year = dt.getUTCFullYear();
  const month = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const day = String(dt.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getMonthStartIST(dateStr: string): string {
  return `${dateStr.slice(0, 7)}-01`;
}

export function formatINR(amount: number | null | undefined): string {
  const numeric = typeof amount === 'number' && !Number.isNaN(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(numeric);
}

export function formatDateDisplay(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(dt);
}

export function formatDateShort(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    day: '2-digit',
    month: 'short',
  }).format(dt);
}

export function formatDateTimeIST(isoStr: string | null | undefined): string {
  if (!isoStr) return '—';
  const dt = new Date(isoStr);
  if (Number.isNaN(dt.getTime())) return isoStr;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(dt);
}

export function normalizeSlotTime(timeStr: string | null | undefined): string {
  if (!timeStr) return '';
  const trimmed = timeStr.trim();
  const match = trimmed.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return trimmed;
  const hh = match[1].padStart(2, '0');
  const mm = match[2];
  return `${hh}:${mm}`;
}

export function formatSlotTime(timeStr: string | null | undefined): string {
  if (!timeStr) return '—';
  const normalized = normalizeSlotTime(timeStr);
  const parts = normalized.split(':');
  if (parts.length < 2) return timeStr;
  const hour24 = Number(parts[0]);
  const minute = Number(parts[1]);
  if (Number.isNaN(hour24) || Number.isNaN(minute)) return timeStr;
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${String(minute).padStart(2, '0')} ${period}`;
}

export function getBookingCustomerName(b: Booking): string {
  if (b.user_id && b.profiles?.full_name) {
    return b.profiles.full_name;
  }
  if (!b.user_id && b.walkin_name) {
    return b.walkin_name;
  }
  return b.walkin_name || b.profiles?.full_name || b.profiles?.email || 'Walk-in';
}

export function getBookingCustomerMobile(b: Booking): string {
  if (b.user_id && b.profiles?.mobile) {
    return b.profiles.mobile;
  }
  if (!b.user_id && b.walkin_mobile) {
    return b.walkin_mobile;
  }
  return b.walkin_mobile || b.profiles?.mobile || '';
}

export function getBookingCustomerEmail(b: Booking): string {
  if (b.user_id && b.profiles?.email) {
    return b.profiles.email;
  }
  return b.profiles?.email || '';
}

export function getBookingCarName(b: Booking): string {
  if (b.cars) {
    return `${b.cars.brand} ${b.cars.model}`.trim();
  }
  if (b.walkin_car) {
    return b.walkin_car;
  }
  return '—';
}

export function getBookingCarReg(b: Booking): string {
  if (b.cars?.reg_number) {
    return b.cars.reg_number;
  }
  if (!b.user_id && b.walkin_car) {
    return 'Walk-in';
  }
  return '—';
}

export function getBookingCarBrand(b: Booking): string | null {
  if (b.cars?.brand) return b.cars.brand;
  return null;
}

export function isRepairService(b: Booking): boolean {
  return /repair/i.test(b.services?.name ?? '');
}

const STATUS_LABELS: Record<BookingStatus, string> = {
  booked: 'Booked',
  confirmed: 'Confirmed',
  arrived: 'Arrived',
  servicing: 'Servicing',
  washing: 'Washing',
  ready: 'Ready',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export function getStatusLabel(status: string): string {
  return STATUS_LABELS[status as BookingStatus] ?? status;
}

export function getStatusBadgeClasses(status: string): string {
  switch (status) {
    case 'booked':
      return 'bg-[#EFF3FF] text-[#4166E0] border-[#D6E0FA]';
    case 'confirmed':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    case 'arrived':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'servicing':
      return 'bg-sky-50 text-sky-800 border-sky-200';
    case 'washing':
      return 'bg-cyan-50 text-cyan-800 border-cyan-200';
    case 'ready':
      return 'bg-teal-50 text-teal-800 border-teal-200';
    case 'completed':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'cancelled':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

export function maskPhone(phone: string | null | undefined): string {
  const trimmed = (phone ?? '').trim();
  if (!trimmed) return '';
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length <= 2) return '••';
  const last2 = digits.slice(-2);
  if (trimmed.startsWith('+91') || (digits.length === 12 && digits.startsWith('91'))) {
    return `+91 ••••••••${last2}`;
  }
  const maskLen = Math.max(6, digits.length - 2);
  return `${'•'.repeat(maskLen)}${last2}`;
}

export function maskEmail(email: string | null | undefined): string {
  const trimmed = (email ?? '').trim();
  if (!trimmed) return '';
  const atIndex = trimmed.indexOf('@');
  if (atIndex <= 0) return '•••';
  const firstChar = trimmed[0];
  const domain = trimmed.slice(atIndex + 1);
  return `${firstChar}•••@${domain}`;
}
