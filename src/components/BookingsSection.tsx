import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { useRole } from '../context/RoleContext';
import {
  formatDateDisplay,
  formatINR,
  formatSlotTime,
  getBookingCarName,
  getBookingCarReg,
  getBookingCustomerMobile,
  getBookingCustomerName,
  getStatusBadgeClasses,
  getStatusLabel,
  getTodayIST,
  maskPhone,
} from '../lib/formatters';
import type { Booking } from '../types/database';

type BookingsTab = 'today' | 'upcoming' | 'past' | 'cancelled';

interface BookingsSectionProps {
  bookings: Booking[];
  onSelectBooking: (booking: Booking) => void;
}

const PAGE_SIZE = 25;

export const BookingsSection: React.FC<BookingsSectionProps> = ({
  bookings,
  onSelectBooking,
}) => {
  const { isViewer } = useRole();
  const [tab, setTab] = useState<BookingsTab>('today');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const todayIST = getTodayIST();

  const tabCounts = useMemo(() => {
    let today = 0;
    let upcoming = 0;
    let past = 0;
    let cancelled = 0;
    for (const b of bookings) {
      if (b.status === 'cancelled') {
        cancelled += 1;
      } else if (b.booking_date === todayIST) {
        today += 1;
      } else if (b.booking_date > todayIST) {
        upcoming += 1;
      } else {
        past += 1;
      }
    }
    return { today, upcoming, past, cancelled };
  }, [bookings, todayIST]);

  const filteredBookings = useMemo(() => {
    const q = search.trim().toLowerCase();

    const list = bookings.filter((b) => {
      if (tab === 'cancelled') {
        if (b.status !== 'cancelled') return false;
      } else if (tab === 'today') {
        if (b.status === 'cancelled' || b.booking_date !== todayIST) return false;
      } else if (tab === 'upcoming') {
        if (b.status === 'cancelled' || b.booking_date <= todayIST) return false;
      } else if (tab === 'past') {
        if (b.status === 'cancelled' || b.booking_date >= todayIST) return false;
      }

      if (!q) return true;
      const reg = getBookingCarReg(b).toLowerCase();
      const name = getBookingCustomerName(b).toLowerCase();
      const mobile = getBookingCustomerMobile(b).toLowerCase();
      const code = (b.code ?? '').toLowerCase();
      return (
        reg.includes(q) || name.includes(q) || mobile.includes(q) || code.includes(q)
      );
    });

    if (tab === 'today' || tab === 'upcoming') {
      return [...list].sort((a, b) => {
        const dateCmp = a.booking_date.localeCompare(b.booking_date);
        return dateCmp !== 0 ? dateCmp : a.slot_time.localeCompare(b.slot_time);
      });
    }

    return [...list].sort((a, b) => {
      const dateCmp = b.booking_date.localeCompare(a.booking_date);
      return dateCmp !== 0 ? dateCmp : b.slot_time.localeCompare(a.slot_time);
    });
  }, [bookings, search, tab, todayIST]);

  const totalPages = Math.max(1, Math.ceil(filteredBookings.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = filteredBookings.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const handleTabChange = (nextTab: BookingsTab) => {
    setTab(nextTab);
    setPage(1);
  };

  return (
    <div className="space-y-5">
      {/* Tabs & Search */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div
          role="tablist"
          aria-label="Booking categories"
          className="inline-flex items-center gap-1 p-1 bg-[#F5F7FD] border border-[#E3E7F2] rounded-lg self-start"
        >
          {(
            [
              { id: 'today', label: 'Today', count: tabCounts.today },
              { id: 'upcoming', label: 'Upcoming', count: tabCounts.upcoming },
              { id: 'past', label: 'Past', count: tabCounts.past },
              { id: 'cancelled', label: 'Cancelled', count: tabCounts.cancelled },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => handleTabChange(item.id)}
                className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-white text-[#141A3C] border border-[#E3E7F2]'
                    : 'text-[#141A3C]/65 hover:text-[#141A3C]'
                }`}
              >
                {item.label}{' '}
                <span className="ml-1 text-[#141A3C]/50 tabular-nums">{item.count}</span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-[#141A3C]/45 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search reg no., name, mobile or code"
            className="w-full h-10 pl-9 pr-3 text-sm bg-white border border-[#E3E7F2] rounded-lg text-[#141A3C] placeholder:text-[#141A3C]/45 focus:outline-none focus:border-[#4166E0]"
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-[#E3E7F2] rounded-xl overflow-hidden">
        {pageRows.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-[#141A3C]/60">
            No bookings match the current filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E3E7F2] bg-[#F5F7FD] text-xs font-medium text-[#141A3C]/65">
                  <th className="py-3 px-4 whitespace-nowrap">Code</th>
                  <th className="py-3 px-4 whitespace-nowrap">Date &amp; Time</th>
                  <th className="py-3 px-4 whitespace-nowrap">Bay</th>
                  <th className="py-3 px-4 whitespace-nowrap">Registration</th>
                  <th className="py-3 px-4 whitespace-nowrap">Car</th>
                  <th className="py-3 px-4 whitespace-nowrap">Customer</th>
                  <th className="py-3 px-4 whitespace-nowrap">Service</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Price</th>
                  <th className="py-3 px-4 whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3E7F2] text-sm">
                {pageRows.map((b) => {
                  const mobile = getBookingCustomerMobile(b);
                  const price = b.price_inr ?? b.services?.price_inr ?? 0;
                  return (
                    <tr
                      key={b.id}
                      onClick={() => onSelectBooking(b)}
                      className="hover:bg-[#F5F7FD]/80 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-[#4166E0] tabular-nums whitespace-nowrap">
                        {b.code}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#141A3C] tabular-nums whitespace-nowrap">
                        {formatDateDisplay(b.booking_date)} · {formatSlotTime(b.slot_time)}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-[#141A3C] tabular-nums whitespace-nowrap">
                        Bay {b.bay_id}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs font-medium text-[#141A3C] tabular-nums whitespace-nowrap">
                        {getBookingCarReg(b)}
                      </td>
                      <td className="py-3 px-4 text-sm text-[#141A3C] whitespace-nowrap">
                        {getBookingCarName(b)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="text-sm text-[#141A3C]">
                          {getBookingCustomerName(b)}
                        </div>
                        {mobile && (
                          <div className="text-xs text-[#141A3C]/55 tabular-nums">
                            {isViewer ? maskPhone(mobile) : mobile}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-sm text-[#141A3C]/85 whitespace-nowrap">
                        {b.services?.name ?? '—'}
                      </td>
                      <td className="py-3 px-4 text-sm font-medium text-[#141A3C] text-right tabular-nums whitespace-nowrap">
                        {price ? formatINR(price) : '—'}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 text-xs font-medium rounded border ${getStatusBadgeClasses(
                            b.status
                          )}`}
                        >
                          {getStatusLabel(b.status)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {filteredBookings.length > 0 && (
          <div className="px-4 py-3 border-t border-[#E3E7F2] flex items-center justify-between text-xs text-[#141A3C]/65">
            <span className="tabular-nums">
              Showing {(safePage - 1) * PAGE_SIZE + 1}–
              {Math.min(safePage * PAGE_SIZE, filteredBookings.length)} of{' '}
              {filteredBookings.length}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E3E7F2] bg-white hover:bg-[#F5F7FD] disabled:opacity-45 text-[#141A3C] font-medium cursor-pointer disabled:cursor-default"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Prev
              </button>
              <span className="tabular-nums px-1">
                Page {safePage} of {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E3E7F2] bg-white hover:bg-[#F5F7FD] disabled:opacity-45 text-[#141A3C] font-medium cursor-pointer disabled:cursor-default"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
