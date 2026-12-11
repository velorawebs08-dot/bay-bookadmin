import React, { useMemo, useState } from 'react';
import { Phone, Check } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Area,
  AreaChart,
} from 'recharts';
import { useRole } from '../context/RoleContext';
import { adminResolveHelp } from '../lib/api';
import {
  addDaysIST,
  formatDateShort,
  formatDateTimeIST,
  formatINR,
  formatSlotTime,
  getBookingCarName,
  getBookingCarReg,
  getBookingCustomerMobile,
  getBookingCustomerName,
  getStatusBadgeClasses,
  getStatusLabel,
  getTodayIST,
} from '../lib/formatters';
import type { Bay, Booking, HelpRequest, TimeSlot } from '../types/database';

interface OverviewSectionProps {
  bookings: Booking[];
  bays: Bay[];
  timeSlots: TimeSlot[];
  helpRequests: HelpRequest[];
  onSelectBooking: (booking: Booking) => void;
  onRefreshHelp: () => Promise<void>;
}

const IN_SERVICE_STATUSES = new Set(['arrived', 'servicing', 'washing', 'ready']);

export const OverviewSection: React.FC<OverviewSectionProps> = ({
  bookings,
  bays,
  timeSlots,
  helpRequests,
  onSelectBooking,
  onRefreshHelp,
}) => {
  const { isViewer, showDemoToast, getWriteErrorMessage } = useRole();
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [helpError, setHelpError] = useState<string | null>(null);

  const todayIST = getTodayIST();

  const bookingsById = useMemo(() => {
    const map = new Map<string, Booking>();
    for (const b of bookings) map.set(b.id, b);
    return map;
  }, [bookings]);

  const todayStats = useMemo(() => {
    const todayRows = bookings.filter((b) => b.booking_date === todayIST);
    const nonCancelled = todayRows.filter((b) => b.status !== 'cancelled');
    const completed = todayRows.filter((b) => b.status === 'completed');
    const cancelled = todayRows.filter((b) => b.status === 'cancelled');
    const inService = todayRows.filter((b) => IN_SERVICE_STATUSES.has(b.status));
    const revenue = completed.reduce((sum, b) => sum + (b.price_inr ?? 0), 0);

    const activeBaysCount = bays.filter((b) => b.is_active).length;
    const totalSlots = activeBaysCount * timeSlots.length;

    const sortedCars = [...nonCancelled].sort((a, b) =>
      a.slot_time.localeCompare(b.slot_time)
    );

    return {
      revenue,
      bookingsCount: nonCancelled.length,
      slotsFilled: nonCancelled.length,
      totalSlots,
      inServiceCount: inService.length,
      completedCount: completed.length,
      cancelledCount: cancelled.length,
      todaysCars: sortedCars,
    };
  }, [bays, bookings, timeSlots.length, todayIST]);

  const last7DaysData = useMemo(() => {
    const days: Array<{
      date: string;
      label: string;
      revenue: number;
      bookings: number;
    }> = [];

    for (let offset = -6; offset <= 0; offset += 1) {
      const dateStr = addDaysIST(todayIST, offset);
      days.push({
        date: dateStr,
        label: formatDateShort(dateStr),
        revenue: 0,
        bookings: 0,
      });
    }

    const indexByDate = new Map(days.map((d, i) => [d.date, i]));

    for (const b of bookings) {
      const idx = indexByDate.get(b.booking_date);
      if (idx === undefined) continue;
      if (b.status !== 'cancelled') {
        days[idx].bookings += 1;
      }
      if (b.status === 'completed') {
        days[idx].revenue += b.price_inr ?? 0;
      }
    }

    return days;
  }, [bookings, todayIST]);

  const openHelpRequests = useMemo(
    () => helpRequests.filter((h) => !h.resolved),
    [helpRequests]
  );

  const handleResolveHelp = async (helpId: string) => {
    if (isViewer) {
      showDemoToast('Read only in demo');
      return;
    }
    setResolvingId(helpId);
    setHelpError(null);
    try {
      await adminResolveHelp(helpId);
      await onRefreshHelp();
    } catch (err) {
      setHelpError(getWriteErrorMessage(err, 'Unable to resolve help request.'));
    } finally {
      setResolvingId(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Today's KPI cards */}
      <section aria-label="Today's summary">
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
          <div className="bg-white border border-[#E3E7F2] rounded-xl p-4">
            <p className="text-xs text-[#141A3C]/60">Today&apos;s Revenue</p>
            <p className="font-heading text-2xl font-semibold text-[#141A3C] mt-1.5 tabular-nums">
              {formatINR(todayStats.revenue)}
            </p>
          </div>
          <div className="bg-white border border-[#E3E7F2] rounded-xl p-4">
            <p className="text-xs text-[#141A3C]/60">Bookings</p>
            <p className="font-heading text-2xl font-semibold text-[#141A3C] mt-1.5 tabular-nums">
              {todayStats.bookingsCount}
            </p>
          </div>
          <div className="bg-white border border-[#E3E7F2] rounded-xl p-4">
            <p className="text-xs text-[#141A3C]/60">Slots Filled</p>
            <p className="font-heading text-2xl font-semibold text-[#141A3C] mt-1.5 tabular-nums">
              {todayStats.slotsFilled} of {todayStats.totalSlots}
            </p>
          </div>
          <div className="bg-white border border-[#E3E7F2] rounded-xl p-4">
            <p className="text-xs text-[#141A3C]/60">Cars in Service</p>
            <p className="font-heading text-2xl font-semibold text-[#4166E0] mt-1.5 tabular-nums">
              {todayStats.inServiceCount}
            </p>
          </div>
          <div className="bg-white border border-[#E3E7F2] rounded-xl p-4">
            <p className="text-xs text-[#141A3C]/60">Completed</p>
            <p className="font-heading text-2xl font-semibold text-emerald-700 mt-1.5 tabular-nums">
              {todayStats.completedCount}
            </p>
          </div>
          <div className="bg-white border border-[#E3E7F2] rounded-xl p-4">
            <p className="text-xs text-[#141A3C]/60">Cancelled</p>
            <p className="font-heading text-2xl font-semibold text-rose-700 mt-1.5 tabular-nums">
              {todayStats.cancelledCount}
            </p>
          </div>
        </div>
      </section>

      {/* 7-day charts */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E3E7F2] rounded-xl p-5">
          <div className="flex items-baseline justify-between mb-4">
            <h2 className="font-heading text-base font-semibold text-[#141A3C]">
              Revenue, last 7 days
            </h2>
            <span className="text-xs text-[#141A3C]/55">Completed bookings</span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={last7DaysData} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
                <defs>
                  <linearGradient id="overviewRevFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4166E0" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#4166E0" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#E3E7F2" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#141A3C', fontSize: 12, opacity: 0.65 }}
                  axisLine={{ stroke: '#E3E7F2' }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v) => formatINR(Number(v))}
                  tick={{ fill: '#141A3C', fontSize: 12, opacity: 0.65 }}
                  axisLine={false}
                  tickLine={false}
                  width={68}
                />
                <Tooltip
                  formatter={(value) => [formatINR(Number(value)), 'Revenue']}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E3E7F2',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="#4166E0"
                  strokeWidth={2}
                  fill="url(#overviewRevFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-[#E3E7F2] rounded-xl p-5">
          <div className="flex items-baseline justify-between mb-4">
            <h2 className="font-heading text-base font-semibold text-[#141A3C]">
              Bookings, last 7 days
            </h2>
            <span className="text-xs text-[#141A3C]/55">Excluding cancelled</span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={last7DaysData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="#E3E7F2" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#141A3C', fontSize: 12, opacity: 0.65 }}
                  axisLine={{ stroke: '#E3E7F2' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#141A3C', fontSize: 12, opacity: 0.65 }}
                  axisLine={false}
                  tickLine={false}
                  width={36}
                />
                <Tooltip
                  formatter={(value) => [Number(value), 'Bookings']}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E3E7F2',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="bookings" fill="#4166E0" radius={[4, 4, 0, 0]} maxBarSize={40} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Today's cars & Open help requests */}
      <section className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        <div className="xl:col-span-2 bg-white border border-[#E3E7F2] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E3E7F2] flex items-center justify-between">
            <h2 className="font-heading text-base font-semibold text-[#141A3C]">
              Today&apos;s cars
            </h2>
            <span className="text-xs text-[#141A3C]/60 tabular-nums">
              {todayStats.todaysCars.length} scheduled
            </span>
          </div>

          {todayStats.todaysCars.length === 0 ? (
            <div className="px-5 py-12 text-center text-sm text-[#141A3C]/60">
              No active bookings scheduled for today.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E3E7F2] bg-[#F5F7FD] text-xs font-medium text-[#141A3C]/65">
                    <th className="py-2.5 px-4 whitespace-nowrap">Time</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">Bay</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">Registration</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">Car</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">Customer</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3E7F2] text-sm">
                  {todayStats.todaysCars.map((b) => (
                    <tr
                      key={b.id}
                      onClick={() => onSelectBooking(b)}
                      className="hover:bg-[#F5F7FD]/80 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4 font-mono text-xs text-[#141A3C] tabular-nums whitespace-nowrap">
                        {formatSlotTime(b.slot_time)}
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
                      <td className="py-3 px-4 text-sm text-[#141A3C]/80 whitespace-nowrap">
                        {getBookingCustomerName(b)}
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
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="bg-white border border-[#E3E7F2] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E3E7F2] flex items-center justify-between">
            <h2 className="font-heading text-base font-semibold text-[#141A3C]">
              Open help requests
            </h2>
            <span className="text-xs text-[#141A3C]/60 tabular-nums">
              {openHelpRequests.length} open
            </span>
          </div>

          {helpError && (
            <div className="mx-4 mt-3 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
              {helpError}
            </div>
          )}

          {openHelpRequests.length === 0 ? (
            <div className="px-5 py-12 text-center text-sm text-[#141A3C]/60">
              All help requests have been resolved.
            </div>
          ) : (
            <ul className="divide-y divide-[#E3E7F2]">
              {openHelpRequests.map((req) => {
                const booking = bookingsById.get(req.booking_id);
                const mobile = booking ? getBookingCustomerMobile(booking) : '';
                return (
                  <li key={req.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-medium text-[#141A3C]">
                          {booking ? getBookingCustomerName(booking) : 'Customer'}
                        </p>
                        <p className="text-xs text-[#141A3C]/60 mt-0.5 tabular-nums">
                          {booking
                            ? `${getBookingCarReg(booking)} · ${getBookingCarName(booking)}`
                            : 'Booking linked'}
                        </p>
                      </div>
                      <span className="text-xs text-[#141A3C]/50 tabular-nums shrink-0">
                        {formatDateTimeIST(req.created_at)}
                      </span>
                    </div>

                    <p className="text-xs text-[#141A3C]/85 bg-[#F5F7FD] border border-[#E3E7F2] rounded-lg p-2.5">
                      {req.message}
                    </p>

                    <div className="flex items-center gap-2">
                      {mobile &&
                        (isViewer ? (
                          <button
                            type="button"
                            disabled
                            title="Read only in demo"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E3E7F2] bg-[#F5F7FD] text-xs font-medium text-[#141A3C]/55 opacity-70 cursor-not-allowed whitespace-nowrap"
                          >
                            <Phone className="w-3.5 h-3.5 text-[#4166E0]/60" />
                            Call
                          </button>
                        ) : (
                          <a
                            href={`tel:${mobile}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E3E7F2] bg-white hover:bg-[#F5F7FD] text-xs font-medium text-[#141A3C] transition-colors whitespace-nowrap"
                          >
                            <Phone className="w-3.5 h-3.5 text-[#4166E0]" />
                            Call
                          </a>
                        ))}
                      <button
                        type="button"
                        disabled={isViewer || resolvingId === req.id}
                        title={isViewer ? 'Read only in demo' : undefined}
                        onClick={() => handleResolveHelp(req.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#4166E0] hover:bg-[#3455C7] disabled:opacity-50 disabled:cursor-not-allowed text-xs font-medium text-white transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Check className="w-3.5 h-3.5" />
                        {resolvingId === req.id ? 'Resolving...' : 'Resolved'}
                      </button>
                      {booking && (
                        <button
                          type="button"
                          onClick={() => onSelectBooking(booking)}
                          className="ml-auto text-xs font-medium text-[#4166E0] hover:underline cursor-pointer whitespace-nowrap"
                        >
                          View booking
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
};
