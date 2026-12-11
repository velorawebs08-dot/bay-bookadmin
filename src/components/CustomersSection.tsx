import React, { useMemo, useState } from 'react';
import { Phone, Search, X } from 'lucide-react';
import { useRole } from '../context/RoleContext';
import {
  formatDateDisplay,
  formatINR,
  formatSlotTime,
  getBookingCarName,
  getBookingCarReg,
  getStatusBadgeClasses,
  getStatusLabel,
  maskEmail,
  maskPhone,
} from '../lib/formatters';
import type { Booking, Car, Profile } from '../types/database';

interface CustomersSectionProps {
  profiles: Profile[];
  cars: Car[];
  bookings: Booking[];
  onSelectBooking: (booking: Booking) => void;
}

interface CustomerSummary {
  key: string;
  name: string;
  mobile: string;
  email: string;
  isWalkIn: boolean;
  carLabels: string[];
  totalVisits: number;
  totalSpent: number;
  lastVisit: string | null;
  bookings: Booking[];
}

export const CustomersSection: React.FC<CustomersSectionProps> = ({
  profiles,
  cars,
  bookings,
  onSelectBooking,
}) => {
  const { isViewer } = useRole();
  const [search, setSearch] = useState('');
  const [selectedCustomerKey, setSelectedCustomerKey] = useState<string | null>(null);

  const customers = useMemo<CustomerSummary[]>(() => {
    const carsByUser = new Map<string, Car[]>();
    for (const c of cars) {
      if (!c.user_id) continue;
      const list = carsByUser.get(c.user_id) ?? [];
      list.push(c);
      carsByUser.set(c.user_id, list);
    }

    const map = new Map<string, CustomerSummary>();

    for (const p of profiles) {
      const userCars = carsByUser.get(p.id) ?? [];
      map.set(`u:${p.id}`, {
        key: `u:${p.id}`,
        name: p.full_name || p.email || 'Registered Customer',
        mobile: p.mobile || '',
        email: p.email || '',
        isWalkIn: false,
        carLabels: userCars.map((c) => `${c.brand} ${c.model} (${c.reg_number})`),
        totalVisits: 0,
        totalSpent: 0,
        lastVisit: null,
        bookings: [],
      });
    }

    for (const b of bookings) {
      let key: string;
      if (b.user_id) {
        key = `u:${b.user_id}`;
        if (!map.has(key)) {
          map.set(key, {
            key,
            name: b.profiles?.full_name || b.profiles?.email || 'Registered Customer',
            mobile: b.profiles?.mobile || '',
            email: b.profiles?.email || '',
            isWalkIn: false,
            carLabels: [],
            totalVisits: 0,
            totalSpent: 0,
            lastVisit: null,
            bookings: [],
          });
        }
      } else {
        const mob = b.walkin_mobile?.trim() ?? '';
        const name = b.walkin_name?.trim() ?? 'Walk-in Customer';
        key = mob ? `w:${mob}` : `w:${name.toLowerCase()}`;
        if (!map.has(key)) {
          map.set(key, {
            key,
            name,
            mobile: mob,
            email: '',
            isWalkIn: true,
            carLabels: [],
            totalVisits: 0,
            totalSpent: 0,
            lastVisit: null,
            bookings: [],
          });
        }
      }

      const entry = map.get(key)!;
      entry.bookings.push(b);

      const carLabel = b.cars
        ? `${b.cars.brand} ${b.cars.model} (${b.cars.reg_number})`
        : b.walkin_car || '';
      if (carLabel && !entry.carLabels.includes(carLabel)) {
        entry.carLabels.push(carLabel);
      }

      if (b.status !== 'cancelled') {
        entry.totalVisits += 1;
        if (!entry.lastVisit || b.booking_date > entry.lastVisit) {
          entry.lastVisit = b.booking_date;
        }
      }
      if (b.status === 'completed') {
        entry.totalSpent += b.price_inr ?? 0;
      }
    }

    const result = Array.from(map.values());
    for (const c of result) {
      c.bookings.sort((a, b) => {
        const dCmp = b.booking_date.localeCompare(a.booking_date);
        return dCmp !== 0 ? dCmp : b.slot_time.localeCompare(a.slot_time);
      });
    }

    return result.sort((a, b) => {
      if (b.totalVisits !== a.totalVisits) return b.totalVisits - a.totalVisits;
      return a.name.localeCompare(b.name);
    });
  }, [bookings, cars, profiles]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.mobile.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.carLabels.some((car) => car.toLowerCase().includes(q))
    );
  }, [customers, search]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.key === selectedCustomerKey) ?? null,
    [customers, selectedCustomerKey]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <p className="text-xs text-[#141A3C]/65 tabular-nums">
          {filtered.length} customers
        </p>
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-[#141A3C]/45 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, mobile, email or car"
            className="w-full h-10 pl-9 pr-3 text-sm bg-white border border-[#E3E7F2] rounded-lg text-[#141A3C] placeholder:text-[#141A3C]/45 focus:outline-none focus:border-[#4166E0]"
          />
        </div>
      </div>

      <div className="bg-white border border-[#E3E7F2] rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-[#141A3C]/60">
            No customers match your search.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E3E7F2] bg-[#F5F7FD] text-xs font-medium text-[#141A3C]/65">
                  <th className="py-3 px-4 whitespace-nowrap">Name</th>
                  <th className="py-3 px-4 whitespace-nowrap">Mobile</th>
                  <th className="py-3 px-4 whitespace-nowrap">Email</th>
                  <th className="py-3 px-4 whitespace-nowrap">Cars</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Total visits</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Total spent</th>
                  <th className="py-3 px-4 whitespace-nowrap">Last visit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3E7F2] text-sm">
                {filtered.map((c) => (
                  <tr
                    key={c.key}
                    onClick={() => setSelectedCustomerKey(c.key)}
                    className="hover:bg-[#F5F7FD]/80 transition-colors cursor-pointer"
                  >
                    <td className="py-3 px-4 font-medium text-[#141A3C] whitespace-nowrap">
                      {c.name}
                      {c.isWalkIn && (
                        <span className="ml-2 text-xs font-normal text-[#141A3C]/50">
                          · Walk-in
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#141A3C]/80 tabular-nums whitespace-nowrap">
                      {c.mobile ? (isViewer ? maskPhone(c.mobile) : c.mobile) : '—'}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#141A3C]/75 whitespace-nowrap">
                      {c.email ? (isViewer ? maskEmail(c.email) : c.email) : '—'}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#141A3C]/80 max-w-xs truncate">
                      {c.carLabels.length > 0 ? c.carLabels.join(', ') : '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-medium text-[#141A3C] tabular-nums whitespace-nowrap">
                      {c.totalVisits}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-[#141A3C] tabular-nums whitespace-nowrap">
                      {formatINR(c.totalSpent)}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#141A3C]/75 tabular-nums whitespace-nowrap">
                      {c.lastVisit ? formatDateDisplay(c.lastVisit) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Customer history drawer */}
      {selectedCustomer && (
        <div
          className="fixed inset-0 z-40 flex justify-end bg-[#141A3C]/35"
          role="dialog"
          aria-modal="true"
          aria-label={`Customer history for ${selectedCustomer.name}`}
        >
          <div className="flex-1" onClick={() => setSelectedCustomerKey(null)} />
          <aside className="w-full max-w-xl bg-white h-full border-l border-[#E3E7F2] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E3E7F2] flex items-center justify-between gap-4">
              <div>
                <h2 className="font-heading text-lg font-semibold text-[#141A3C]">
                  {selectedCustomer.name}
                </h2>
                <p className="text-xs text-[#141A3C]/60 mt-0.5">
                  {selectedCustomer.email
                    ? isViewer
                      ? maskEmail(selectedCustomer.email)
                      : selectedCustomer.email
                    : selectedCustomer.isWalkIn
                      ? 'Walk-in customer'
                      : 'No email'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {selectedCustomer.mobile &&
                  (isViewer ? (
                    <button
                      type="button"
                      disabled
                      title="Read only in demo"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E3E7F2] bg-[#F5F7FD] text-xs font-medium text-[#141A3C]/65 opacity-75 cursor-not-allowed"
                    >
                      <Phone className="w-3.5 h-3.5 text-[#4166E0]/60" />
                      <span className="tabular-nums">
                        {maskPhone(selectedCustomer.mobile)}
                      </span>
                    </button>
                  ) : (
                    <a
                      href={`tel:${selectedCustomer.mobile}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E3E7F2] bg-[#F5F7FD] hover:bg-[#E3E7F2]/60 text-xs font-medium text-[#141A3C]"
                    >
                      <Phone className="w-3.5 h-3.5 text-[#4166E0]" />
                      <span className="tabular-nums">{selectedCustomer.mobile}</span>
                    </a>
                  ))}
                <button
                  type="button"
                  onClick={() => setSelectedCustomerKey(null)}
                  aria-label="Close customer history"
                  className="p-2 rounded-lg text-[#141A3C]/60 hover:text-[#141A3C] hover:bg-[#F5F7FD] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-[#F5F7FD] border border-[#E3E7F2] rounded-lg p-3">
                  <p className="text-xs text-[#141A3C]/60">Total visits</p>
                  <p className="font-heading text-lg font-semibold text-[#141A3C] mt-0.5 tabular-nums">
                    {selectedCustomer.totalVisits}
                  </p>
                </div>
                <div className="bg-[#F5F7FD] border border-[#E3E7F2] rounded-lg p-3">
                  <p className="text-xs text-[#141A3C]/60">Total spent</p>
                  <p className="font-heading text-lg font-semibold text-[#141A3C] mt-0.5 tabular-nums">
                    {formatINR(selectedCustomer.totalSpent)}
                  </p>
                </div>
                <div className="bg-[#F5F7FD] border border-[#E3E7F2] rounded-lg p-3">
                  <p className="text-xs text-[#141A3C]/60">Last visit</p>
                  <p className="font-heading text-sm font-semibold text-[#141A3C] mt-1 tabular-nums">
                    {selectedCustomer.lastVisit
                      ? formatDateDisplay(selectedCustomer.lastVisit)
                      : '—'}
                  </p>
                </div>
              </div>

              <div>
                <h3 className="font-heading text-sm font-semibold text-[#141A3C] mb-2">
                  Vehicles
                </h3>
                {selectedCustomer.carLabels.length === 0 ? (
                  <p className="text-xs text-[#141A3C]/55">No vehicles on file.</p>
                ) : (
                  <ul className="space-y-1.5 text-sm text-[#141A3C]">
                    {selectedCustomer.carLabels.map((car) => (
                      <li
                        key={car}
                        className="px-3 py-2 rounded-lg bg-[#F5F7FD] border border-[#E3E7F2] text-xs font-medium"
                      >
                        {car}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <h3 className="font-heading text-sm font-semibold text-[#141A3C] mb-3">
                  Booking history
                </h3>
                {selectedCustomer.bookings.length === 0 ? (
                  <p className="text-xs text-[#141A3C]/55">No bookings yet.</p>
                ) : (
                  <div className="border border-[#E3E7F2] rounded-xl overflow-hidden">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-[#E3E7F2] bg-[#F5F7FD] text-[#141A3C]/65">
                          <th className="py-2.5 px-3">Date &amp; Time</th>
                          <th className="py-2.5 px-3">Car</th>
                          <th className="py-2.5 px-3">Service</th>
                          <th className="py-2.5 px-3 text-right">Price</th>
                          <th className="py-2.5 px-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E3E7F2]">
                        {selectedCustomer.bookings.map((b) => (
                          <tr
                            key={b.id}
                            onClick={() => onSelectBooking(b)}
                            className="hover:bg-[#F5F7FD]/80 cursor-pointer"
                          >
                            <td className="py-2.5 px-3 tabular-nums whitespace-nowrap">
                              {formatDateDisplay(b.booking_date)} ·{' '}
                              {formatSlotTime(b.slot_time)}
                            </td>
                            <td className="py-2.5 px-3">
                              <span className="font-mono">{getBookingCarReg(b)}</span> ·{' '}
                              {getBookingCarName(b)}
                            </td>
                            <td className="py-2.5 px-3">{b.services?.name ?? '—'}</td>
                            <td className="py-2.5 px-3 text-right tabular-nums">
                              {b.price_inr ? formatINR(b.price_inr) : '—'}
                            </td>
                            <td className="py-2.5 px-3">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded border ${getStatusBadgeClasses(
                                  b.status
                                )}`}
                              >
                                {getStatusLabel(b.status)}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};
