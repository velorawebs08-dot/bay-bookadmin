import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  addDaysIST,
  formatDateShort,
  formatINR,
  formatSlotTime,
  getBookingCarBrand,
  getMonthStartIST,
  getTodayIST,
  normalizeSlotTime,
} from '../lib/formatters';
import type { Booking } from '../types/database';

type RangeKey = 'today' | '7d' | 'month' | '3m';

interface AnalyticsSectionProps {
  bookings: Booking[];
}

function getCustomerKey(b: Booking): string | null {
  if (b.user_id) return `u:${b.user_id}`;
  if (b.walkin_mobile) return `m:${b.walkin_mobile.trim()}`;
  if (b.walkin_name) return `n:${b.walkin_name.trim().toLowerCase()}`;
  return null;
}

export const AnalyticsSection: React.FC<AnalyticsSectionProps> = ({ bookings }) => {
  const [range, setRange] = useState<RangeKey>('7d');

  const todayIST = getTodayIST();

  const { startDate, endDate } = useMemo(() => {
    if (range === 'today') return { startDate: todayIST, endDate: todayIST };
    if (range === '7d') return { startDate: addDaysIST(todayIST, -6), endDate: todayIST };
    if (range === 'month') return { startDate: getMonthStartIST(todayIST), endDate: todayIST };
    return { startDate: addDaysIST(todayIST, -89), endDate: todayIST };
  }, [range, todayIST]);

  const inRangeBookings = useMemo(() => {
    return bookings.filter(
      (b) => b.booking_date >= startDate && b.booking_date <= endDate
    );
  }, [bookings, endDate, startDate]);

  const metrics = useMemo(() => {
    const nonCancelled = inRangeBookings.filter((b) => b.status !== 'cancelled');
    const completed = inRangeBookings.filter((b) => b.status === 'completed');
    const cancelled = inRangeBookings.filter((b) => b.status === 'cancelled');

    const revenue = completed.reduce((sum, b) => sum + (b.price_inr ?? 0), 0);

    const customerCounts = new Map<string, number>();
    for (const b of nonCancelled) {
      const key = getCustomerKey(b);
      if (!key) continue;
      customerCounts.set(key, (customerCounts.get(key) ?? 0) + 1);
    }

    const uniqueCustomers = customerCounts.size;
    let repeatCustomers = 0;
    for (const count of customerCounts.values()) {
      if (count > 1) repeatCustomers += 1;
    }

    const cancellationRate =
      inRangeBookings.length > 0
        ? (cancelled.length / inRangeBookings.length) * 100
        : 0;

    return {
      revenue,
      bookingsCount: nonCancelled.length,
      uniqueCustomers,
      repeatCustomers,
      cancellationRate,
      nonCancelled,
      completed,
      cancelled,
    };
  }, [inRangeBookings]);

  // 1. Revenue trend by date
  const revenueTrend = useMemo(() => {
    const dayMap = new Map<string, number>();

    let cursor = startDate;
    let guard = 0;
    while (cursor <= endDate && guard < 120) {
      dayMap.set(cursor, 0);
      cursor = addDaysIST(cursor, 1);
      guard += 1;
    }

    for (const b of metrics.completed) {
      dayMap.set(b.booking_date, (dayMap.get(b.booking_date) ?? 0) + (b.price_inr ?? 0));
    }

    return Array.from(dayMap.entries()).map(([date, revenue]) => ({
      date,
      label: formatDateShort(date),
      revenue,
    }));
  }, [endDate, metrics.completed, startDate]);

  // 2. Cars by brand (highest first, excluding cancelled)
  const brandData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const b of metrics.nonCancelled) {
      const brand = getBookingCarBrand(b) || (b.walkin_car ? 'Walk-in' : 'Unknown');
      counts.set(brand, (counts.get(brand) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([brand, count]) => ({ brand, count }))
      .sort((a, b) => b.count - a.count);
  }, [metrics.nonCancelled]);

  // 3. Bookings by service (excluding cancelled)
  const serviceData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const b of metrics.nonCancelled) {
      const name = b.services?.name ?? 'Other';
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([service, count]) => ({ service, count }))
      .sort((a, b) => b.count - a.count);
  }, [metrics.nonCancelled]);

  // 4. Busiest time slots (excluding cancelled)
  const slotData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const b of metrics.nonCancelled) {
      const norm = normalizeSlotTime(b.slot_time);
      if (!norm) continue;
      counts.set(norm, (counts.get(norm) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([slot, count]) => ({
        slot: formatSlotTime(slot),
        count,
      }));
  }, [metrics.nonCancelled]);

  // 5. Cancellation reasons
  const cancelReasonData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const b of metrics.cancelled) {
      const reason = b.cancel_reason?.trim() || 'Not specified';
      counts.set(reason, (counts.get(reason) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([reason, count]) => ({ reason, count }))
      .sort((a, b) => b.count - a.count);
  }, [metrics.cancelled]);

  return (
    <div className="space-y-6">
      {/* Range filter */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Analytics time range"
          className="inline-flex items-center gap-1 p-1 bg-[#F5F7FD] border border-[#E3E7F2] rounded-lg"
        >
          {(
            [
              { id: 'today', label: 'Today' },
              { id: '7d', label: '7 days' },
              { id: 'month', label: 'This month' },
              { id: '3m', label: '3 months' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={range === opt.id}
              onClick={() => setRange(opt.id)}
              className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                range === opt.id
                  ? 'bg-white text-[#141A3C] border border-[#E3E7F2]'
                  : 'text-[#141A3C]/65 hover:text-[#141A3C]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <span className="text-xs text-[#141A3C]/60 tabular-nums">
          {formatDateShort(startDate)} – {formatDateShort(endDate)} (IST)
        </span>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4">
        <div className="bg-white border border-[#E3E7F2] rounded-xl p-4">
          <p className="text-xs text-[#141A3C]/60">Revenue</p>
          <p className="font-heading text-2xl font-semibold text-[#141A3C] mt-1.5 tabular-nums">
            {formatINR(metrics.revenue)}
          </p>
        </div>
        <div className="bg-white border border-[#E3E7F2] rounded-xl p-4">
          <p className="text-xs text-[#141A3C]/60">Bookings</p>
          <p className="font-heading text-2xl font-semibold text-[#141A3C] mt-1.5 tabular-nums">
            {metrics.bookingsCount}
          </p>
        </div>
        <div className="bg-white border border-[#E3E7F2] rounded-xl p-4">
          <p className="text-xs text-[#141A3C]/60">Unique customers</p>
          <p className="font-heading text-2xl font-semibold text-[#141A3C] mt-1.5 tabular-nums">
            {metrics.uniqueCustomers}
          </p>
        </div>
        <div className="bg-white border border-[#E3E7F2] rounded-xl p-4">
          <p className="text-xs text-[#141A3C]/60">Repeat customers</p>
          <p className="font-heading text-2xl font-semibold text-[#4166E0] mt-1.5 tabular-nums">
            {metrics.repeatCustomers}
          </p>
        </div>
        <div className="bg-white border border-[#E3E7F2] rounded-xl p-4">
          <p className="text-xs text-[#141A3C]/60">Cancellation rate</p>
          <p className="font-heading text-2xl font-semibold text-rose-700 mt-1.5 tabular-nums">
            {metrics.cancellationRate.toFixed(1)}%
          </p>
        </div>
      </div>

      {/* Revenue trend */}
      <div className="bg-white border border-[#E3E7F2] rounded-xl p-5">
        <div className="flex items-baseline justify-between mb-4">
          <h2 className="font-heading text-base font-semibold text-[#141A3C]">
            Revenue trend
          </h2>
          <span className="text-xs text-[#141A3C]/55">Completed bookings</span>
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={revenueTrend} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
              <defs>
                <linearGradient id="analyticsRevFill" x1="0" y1="0" x2="0" y2="1">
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
                width={72}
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
                fill="url(#analyticsRevFill)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Brand & Service charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E3E7F2] rounded-xl p-5">
          <div className="flex items-baseline justify-between mb-4">
            <h2 className="font-heading text-base font-semibold text-[#141A3C]">
              Cars by brand
            </h2>
            <span className="text-xs text-[#141A3C]/55">Highest first</span>
          </div>
          {brandData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm text-[#141A3C]/55">
              No vehicle data in this range.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={brandData}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 16, bottom: 0 }}
                >
                  <CartesianGrid stroke="#E3E7F2" strokeDasharray="3 3" horizontal={false} />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tick={{ fill: '#141A3C', fontSize: 12, opacity: 0.65 }}
                    axisLine={{ stroke: '#E3E7F2' }}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="brand"
                    width={100}
                    tick={{ fill: '#141A3C', fontSize: 12, opacity: 0.85 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(v) => [Number(v), 'Cars']}
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #E3E7F2',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" fill="#4166E0" radius={[0, 4, 4, 0]} maxBarSize={26} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white border border-[#E3E7F2] rounded-xl p-5">
          <div className="flex items-baseline justify-between mb-4">
            <h2 className="font-heading text-base font-semibold text-[#141A3C]">
              Bookings by service
            </h2>
            <span className="text-xs text-[#141A3C]/55">Excluding cancelled</span>
          </div>
          {serviceData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm text-[#141A3C]/55">
              No service data in this range.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={serviceData}
                  margin={{ top: 4, right: 8, left: 0, bottom: 16 }}
                >
                  <CartesianGrid stroke="#E3E7F2" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="service"
                    tick={{ fill: '#141A3C', fontSize: 11, opacity: 0.75 }}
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
                    formatter={(v) => [Number(v), 'Bookings']}
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #E3E7F2',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" fill="#141A3C" radius={[4, 4, 0, 0]} maxBarSize={42} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Busiest time slots & Cancellation reasons */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E3E7F2] rounded-xl p-5">
          <div className="flex items-baseline justify-between mb-4">
            <h2 className="font-heading text-base font-semibold text-[#141A3C]">
              Busiest time slots
            </h2>
            <span className="text-xs text-[#141A3C]/55">Excluding cancelled</span>
          </div>
          {slotData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm text-[#141A3C]/55">
              No slot data in this range.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={slotData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="#E3E7F2" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="slot"
                    tick={{ fill: '#141A3C', fontSize: 11, opacity: 0.75 }}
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
                    formatter={(v) => [Number(v), 'Bookings']}
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #E3E7F2',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" fill="#4166E0" radius={[4, 4, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white border border-[#E3E7F2] rounded-xl p-5">
          <div className="flex items-baseline justify-between mb-4">
            <h2 className="font-heading text-base font-semibold text-[#141A3C]">
              Cancellation reasons
            </h2>
            <span className="text-xs text-[#141A3C]/55">
              {metrics.cancelled.length} cancelled
            </span>
          </div>
          {cancelReasonData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm text-[#141A3C]/55">
              No cancellations in this range.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={cancelReasonData}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 16, bottom: 0 }}
                >
                  <CartesianGrid stroke="#E3E7F2" strokeDasharray="3 3" horizontal={false} />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tick={{ fill: '#141A3C', fontSize: 12, opacity: 0.65 }}
                    axisLine={{ stroke: '#E3E7F2' }}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="reason"
                    width={130}
                    tick={{ fill: '#141A3C', fontSize: 11, opacity: 0.85 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(v) => [Number(v), 'Cancellations']}
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #E3E7F2',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" fill="#E11D48" radius={[0, 4, 4, 0]} maxBarSize={26} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
