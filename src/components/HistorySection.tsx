import React, { useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import { useRole } from '../context/RoleContext';
import {
  formatDateDisplay,
  formatINR,
  formatSlotTime,
  getBookingCarBrand,
  getBookingCarName,
  getBookingCarReg,
  getBookingCustomerMobile,
  getBookingCustomerName,
  getStatusBadgeClasses,
  getStatusLabel,
  getTodayIST,
  maskPhone,
} from '../lib/formatters';
import type { Booking, Service } from '../types/database';

interface HistorySectionProps {
  bookings: Booking[];
  services: Service[];
  onSelectBooking: (booking: Booking) => void;
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export const HistorySection: React.FC<HistorySectionProps> = ({
  bookings,
  services,
  onSelectBooking,
}) => {
  const { isViewer } = useRole();
  const todayIST = getTodayIST();
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [brandFilter, setBrandFilter] = useState('');
  const [serviceFilter, setServiceFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');

  // Every past booking (before today, or already completed/cancelled)
  const pastBookings = useMemo(() => {
    return bookings
      .filter(
        (b) =>
          b.booking_date < todayIST ||
          b.status === 'completed' ||
          b.status === 'cancelled'
      )
      .sort((a, b) => {
        const dCmp = b.booking_date.localeCompare(a.booking_date);
        return dCmp !== 0 ? dCmp : b.slot_time.localeCompare(a.slot_time);
      });
  }, [bookings, todayIST]);

  const brands = useMemo(() => {
    const set = new Set<string>();
    for (const b of pastBookings) {
      const brand = getBookingCarBrand(b);
      if (brand) set.add(brand);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [pastBookings]);

  const serviceOptions = useMemo(() => {
    const names = new Set<string>();
    for (const s of services) names.add(s.name);
    for (const b of pastBookings) {
      if (b.services?.name) names.add(b.services.name);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [pastBookings, services]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return pastBookings.filter((b) => {
      if (dateFrom && b.booking_date < dateFrom) return false;
      if (dateTo && b.booking_date > dateTo) return false;
      if (brandFilter && getBookingCarBrand(b) !== brandFilter) return false;
      if (serviceFilter && (b.services?.name ?? '') !== serviceFilter) return false;
      if (statusFilter && b.status !== statusFilter) return false;

      if (!q) return true;
      const reg = getBookingCarReg(b).toLowerCase();
      const name = getBookingCustomerName(b).toLowerCase();
      const mobile = getBookingCustomerMobile(b).toLowerCase();
      const code = (b.code ?? '').toLowerCase();
      const car = getBookingCarName(b).toLowerCase();
      return (
        reg.includes(q) ||
        name.includes(q) ||
        mobile.includes(q) ||
        code.includes(q) ||
        car.includes(q)
      );
    });
  }, [brandFilter, dateFrom, dateTo, pastBookings, search, serviceFilter, statusFilter]);

  const handleExportCsv = () => {
    const headers = [
      'Code',
      'Date',
      'Time',
      'Bay',
      'Registration',
      'Car',
      'Customer',
      'Mobile',
      'Service',
      'Price INR',
      'Status',
      'Cancel Reason',
    ];

    const rows = filtered.map((b) => {
      const mobile = getBookingCustomerMobile(b);
      return [
        b.code,
        b.booking_date,
        formatSlotTime(b.slot_time),
        `Bay ${b.bay_id}`,
        getBookingCarReg(b),
        getBookingCarName(b),
        getBookingCustomerName(b),
        isViewer ? maskPhone(mobile) : mobile,
        b.services?.name ?? '',
        b.price_inr ?? b.services?.price_inr ?? '',
        b.status,
        b.cancel_reason ?? '',
      ];
    });

    const csvContent = [headers, ...rows]
      .map((line) => line.map(escapeCsvCell).join(','))
      .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `baybook-history-${todayIST}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const resetFilters = () => {
    setDateFrom('');
    setDateTo('');
    setBrandFilter('');
    setServiceFilter('');
    setStatusFilter('');
    setSearch('');
  };

  return (
    <div className="space-y-5">
      {/* Filters & CSV Export */}
      <div className="bg-white border border-[#E3E7F2] rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div>
            <label htmlFor="hist-from" className="block text-[11px] font-medium text-[#141A3C]/60 mb-1">
              From date
            </label>
            <input
              id="hist-from"
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full h-9 px-2.5 text-xs bg-white border border-[#E3E7F2] rounded-lg text-[#141A3C] tabular-nums focus:outline-none focus:border-[#4166E0]"
            />
          </div>
          <div>
            <label htmlFor="hist-to" className="block text-[11px] font-medium text-[#141A3C]/60 mb-1">
              To date
            </label>
            <input
              id="hist-to"
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full h-9 px-2.5 text-xs bg-white border border-[#E3E7F2] rounded-lg text-[#141A3C] tabular-nums focus:outline-none focus:border-[#4166E0]"
            />
          </div>
          <div>
            <label htmlFor="hist-brand" className="block text-[11px] font-medium text-[#141A3C]/60 mb-1">
              Brand
            </label>
            <select
              id="hist-brand"
              value={brandFilter}
              onChange={(e) => setBrandFilter(e.target.value)}
              className="w-full h-9 px-2.5 text-xs bg-white border border-[#E3E7F2] rounded-lg text-[#141A3C] focus:outline-none focus:border-[#4166E0]"
            >
              <option value="">All brands</option>
              {brands.map((brand) => (
                <option key={brand} value={brand}>
                  {brand}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="hist-service" className="block text-[11px] font-medium text-[#141A3C]/60 mb-1">
              Service
            </label>
            <select
              id="hist-service"
              value={serviceFilter}
              onChange={(e) => setServiceFilter(e.target.value)}
              className="w-full h-9 px-2.5 text-xs bg-white border border-[#E3E7F2] rounded-lg text-[#141A3C] focus:outline-none focus:border-[#4166E0]"
            >
              <option value="">All services</option>
              {serviceOptions.map((svc) => (
                <option key={svc} value={svc}>
                  {svc}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="hist-status" className="block text-[11px] font-medium text-[#141A3C]/60 mb-1">
              Status
            </label>
            <select
              id="hist-status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full h-9 px-2.5 text-xs bg-white border border-[#E3E7F2] rounded-lg text-[#141A3C] focus:outline-none focus:border-[#4166E0]"
            >
              <option value="">All statuses</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
              <option value="booked">Booked</option>
              <option value="confirmed">Confirmed</option>
              <option value="arrived">Arrived</option>
              <option value="servicing">Servicing</option>
              <option value="washing">Washing</option>
              <option value="ready">Ready</option>
            </select>
          </div>
          <div>
            <label htmlFor="hist-search" className="block text-[11px] font-medium text-[#141A3C]/60 mb-1">
              Search
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#141A3C]/45 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="hist-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Reg, name, code..."
                className="w-full h-9 pl-8 pr-2.5 text-xs bg-white border border-[#E3E7F2] rounded-lg text-[#141A3C] placeholder:text-[#141A3C]/45 focus:outline-none focus:border-[#4166E0]"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-3">
            <span className="text-xs text-[#141A3C]/65 tabular-nums">
              {filtered.length} matching records
            </span>
            {(dateFrom || dateTo || brandFilter || serviceFilter || statusFilter || search) && (
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs font-medium text-[#4166E0] hover:underline cursor-pointer"
              >
                Reset filters
              </button>
            )}
          </div>
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#4166E0] hover:bg-[#3455C7] disabled:opacity-50 text-xs font-medium text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-[#E3E7F2] rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-[#141A3C]/60">
            No past bookings match these filters.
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
                {filtered.map((b) => {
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
                      <td className="py-3 px-4 text-sm text-[#141A3C]/85 whitespace-nowrap">
                        {getBookingCustomerName(b)}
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
      </div>
    </div>
  );
};
