import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Lock, Unlock } from 'lucide-react';
import { useRole } from '../context/RoleContext';
import { adminSetClosure } from '../lib/api';
import {
  addDaysIST,
  formatDateDisplay,
  formatSlotTime,
  getBookingCarName,
  getBookingCarReg,
  getTodayIST,
  normalizeSlotTime,
} from '../lib/formatters';
import type { Bay, BayStateRow, BayStateValue, Booking, TimeSlot } from '../types/database';

interface GarageSlotsSectionProps {
  selectedDate: string;
  onChangeDate: (date: string) => void;
  bays: Bay[];
  timeSlots: TimeSlot[];
  bayStates: BayStateRow[];
  bookings: Booking[];
  slotsLoading: boolean;
  onRefreshSlots: () => Promise<void>;
  onSelectBooking: (booking: Booking) => void;
}

const STATE_STYLE: Record<
  BayStateValue,
  { container: string; label: string; labelText: string }
> = {
  free: {
    container: 'bg-emerald-50/70 border-emerald-200',
    label: 'Free',
    labelText: 'text-emerald-800',
  },
  on_hold: {
    container: 'bg-amber-50 border-amber-200',
    label: 'On hold',
    labelText: 'text-amber-800',
  },
  booked: {
    container: 'bg-rose-50 border-rose-200',
    label: 'Booked',
    labelText: 'text-rose-800',
  },
  in_service: {
    container: 'bg-sky-50 border-sky-200',
    label: 'In service',
    labelText: 'text-sky-800',
  },
  closed: {
    container: 'bg-slate-100 border-slate-200',
    label: 'Closed',
    labelText: 'text-slate-600',
  },
};

export const GarageSlotsSection: React.FC<GarageSlotsSectionProps> = ({
  selectedDate,
  onChangeDate,
  bays,
  timeSlots,
  bayStates,
  bookings,
  slotsLoading,
  onRefreshSlots,
  onSelectBooking,
}) => {
  const { isViewer, showDemoToast, getWriteErrorMessage } = useRole();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [slotError, setSlotError] = useState<string | null>(null);

  const todayIST = getTodayIST();

  const orderedBays = useMemo(() => {
    if (bays.length > 0) {
      return [...bays].sort((a, b) => Number(a.id) - Number(b.id));
    }
    return [1, 2, 3, 4].map((id) => ({ id, is_active: true }));
  }, [bays]);

  const orderedTimeSlots = useMemo(() => {
    if (timeSlots.length > 0) {
      return [...timeSlots].sort((a, b) =>
        normalizeSlotTime(a.slot_time).localeCompare(normalizeSlotTime(b.slot_time))
      );
    }
    const uniqueTimes = Array.from(new Set(bayStates.map((s) => s.slot_time))).sort((a, b) =>
      normalizeSlotTime(a).localeCompare(normalizeSlotTime(b))
    );
    return uniqueTimes.map((slot_time) => ({ slot_time }));
  }, [bayStates, timeSlots]);

  const stateMap = useMemo(() => {
    const map = new Map<string, BayStateValue>();
    for (const row of bayStates) {
      const key = `${normalizeSlotTime(row.slot_time)}::${String(row.bay_id)}`;
      map.set(key, row.state);
    }
    return map;
  }, [bayStates]);

  const bookingMap = useMemo(() => {
    const map = new Map<string, Booking>();
    for (const b of bookings) {
      if (b.booking_date !== selectedDate) continue;
      if (b.status === 'cancelled') continue;
      const key = `${normalizeSlotTime(b.slot_time)}::${String(b.bay_id)}`;
      if (!map.has(key)) {
        map.set(key, b);
      }
    }
    return map;
  }, [bookings, selectedDate]);

  const handleToggleClosure = async (
    bayId: number | string,
    slotTime: string,
    closed: boolean
  ) => {
    if (isViewer) {
      showDemoToast('Read only in demo');
      return;
    }
    const key = `${normalizeSlotTime(slotTime)}::${String(bayId)}`;
    setBusyKey(key);
    setSlotError(null);
    try {
      await adminSetClosure({
        bayId,
        date: selectedDate,
        slotTime,
        closed,
      });
      await onRefreshSlots();
    } catch (err) {
      setSlotError(getWriteErrorMessage(err, 'Unable to update slot closure.'));
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Date toolbar & state legend */}
      <div className="bg-white border border-[#E3E7F2] rounded-xl p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onChangeDate(addDaysIST(selectedDate, -1))}
            aria-label="Previous day"
            className="h-10 w-10 inline-flex items-center justify-center rounded-lg border border-[#E3E7F2] bg-white hover:bg-[#F5F7FD] text-[#141A3C] transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <input
            type="date"
            aria-label="Select garage slot date"
            value={selectedDate}
            onChange={(e) => {
              if (e.target.value) onChangeDate(e.target.value);
            }}
            className="h-10 px-3 rounded-lg border border-[#E3E7F2] bg-white text-sm font-medium text-[#141A3C] tabular-nums focus:outline-none focus:border-[#4166E0]"
          />
          <button
            type="button"
            onClick={() => onChangeDate(addDaysIST(selectedDate, 1))}
            aria-label="Next day"
            className="h-10 w-10 inline-flex items-center justify-center rounded-lg border border-[#E3E7F2] bg-white hover:bg-[#F5F7FD] text-[#141A3C] transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          {selectedDate !== todayIST && (
            <button
              type="button"
              onClick={() => onChangeDate(todayIST)}
              className="h-10 px-3.5 rounded-lg border border-[#E3E7F2] bg-[#F5F7FD] hover:bg-[#E3E7F2]/60 text-xs font-medium text-[#141A3C] transition-colors cursor-pointer whitespace-nowrap"
            >
              Today
            </button>
          )}
          <span className="ml-2 text-xs text-[#141A3C]/65 tabular-nums">
            {formatDateDisplay(selectedDate)}
            {slotsLoading ? ' · Updating...' : ''}
          </span>
        </div>

        {/* Explicit color + label legend */}
        <div className="flex flex-wrap items-center gap-3 text-xs">
          {(['free', 'on_hold', 'booked', 'in_service', 'closed'] as BayStateValue[]).map(
            (st) => (
              <div key={st} className="inline-flex items-center gap-1.5">
                <span
                  className={`inline-block w-3 h-3 rounded-sm border ${STATE_STYLE[st].container}`}
                />
                <span className="text-[#141A3C]/75 font-medium">{STATE_STYLE[st].label}</span>
              </div>
            )
          )}
        </div>
      </div>

      {slotError && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
          {slotError}
        </div>
      )}

      {/* Slots matrix */}
      <div className="bg-white border border-[#E3E7F2] rounded-xl overflow-hidden">
        {orderedTimeSlots.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-[#141A3C]/60">
            No time slots configured for this garage.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E3E7F2] bg-[#F5F7FD]">
                  <th className="py-3 px-4 text-xs font-semibold text-[#141A3C]/70 w-32 whitespace-nowrap">
                    Time slot
                  </th>
                  {orderedBays.map((bay) => (
                    <th
                      key={String(bay.id)}
                      className="py-3 px-3 text-xs font-semibold text-[#141A3C] whitespace-nowrap"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span>Bay {bay.id}</span>
                        {!bay.is_active && (
                          <span className="text-[11px] font-normal text-[#141A3C]/55">
                            Inactive
                          </span>
                        )}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3E7F2]">
                {orderedTimeSlots.map((slot) => {
                  const normTime = normalizeSlotTime(slot.slot_time);
                  return (
                    <tr key={slot.slot_time}>
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-[#141A3C] tabular-nums whitespace-nowrap bg-[#F5F7FD]/40">
                        {formatSlotTime(slot.slot_time)}
                      </td>
                      {orderedBays.map((bay) => {
                        const cellKey = `${normTime}::${String(bay.id)}`;
                        const booking = bookingMap.get(cellKey);
                        const rpcState = stateMap.get(cellKey);

                        // Derive effective state, prioritizing live booking if RPC hasn't caught up yet
                        let effectiveState: BayStateValue = rpcState ?? 'free';
                        if (booking) {
                          if (
                            booking.status === 'arrived' ||
                            booking.status === 'servicing' ||
                            booking.status === 'washing' ||
                            booking.status === 'ready'
                          ) {
                            effectiveState = 'in_service';
                          } else if (effectiveState === 'free') {
                            effectiveState = 'booked';
                          }
                        }

                        const style = STATE_STYLE[effectiveState];
                        const isBusy = busyKey === cellKey;

                        return (
                          <td key={cellKey} className="p-2 align-top">
                            {booking ? (
                              <button
                                type="button"
                                onClick={() => onSelectBooking(booking)}
                                className={`w-full text-left p-2.5 rounded-lg border transition-colors hover:brightness-98 cursor-pointer ${style.container}`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className={`text-[11px] font-semibold ${style.labelText}`}>
                                    {style.label}
                                  </span>
                                  <span className="font-mono text-[11px] text-[#141A3C]/65 tabular-nums">
                                    {booking.code}
                                  </span>
                                </div>
                                <p className="font-mono text-xs font-semibold text-[#141A3C] mt-1 truncate tabular-nums">
                                  {getBookingCarReg(booking)}
                                </p>
                                <p className="text-xs text-[#141A3C]/80 truncate">
                                  {getBookingCarName(booking)}
                                </p>
                              </button>
                            ) : effectiveState === 'free' ? (
                              <div
                                className={`p-2.5 rounded-lg border flex items-center justify-between gap-2 ${style.container}`}
                              >
                                <span className={`text-xs font-medium ${style.labelText}`}>
                                  {style.label}
                                </span>
                                <button
                                  type="button"
                                  disabled={isViewer || isBusy}
                                  title={isViewer ? 'Read only in demo' : undefined}
                                  onClick={() =>
                                    handleToggleClosure(bay.id, slot.slot_time, true)
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white border border-emerald-200 hover:bg-emerald-50 text-[11px] font-medium text-[#141A3C] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                                >
                                  <Lock className="w-3 h-3 text-[#141A3C]/60" />
                                  {isBusy ? 'Saving...' : 'Close slot'}
                                </button>
                              </div>
                            ) : effectiveState === 'closed' ? (
                              <div
                                className={`p-2.5 rounded-lg border flex items-center justify-between gap-2 ${style.container}`}
                              >
                                <span className={`text-xs font-medium ${style.labelText}`}>
                                  {style.label}
                                </span>
                                <button
                                  type="button"
                                  disabled={isViewer || isBusy}
                                  title={isViewer ? 'Read only in demo' : undefined}
                                  onClick={() =>
                                    handleToggleClosure(bay.id, slot.slot_time, false)
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white border border-slate-300 hover:bg-slate-50 text-[11px] font-medium text-[#141A3C] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                                >
                                  <Unlock className="w-3 h-3 text-[#4166E0]" />
                                  {isBusy ? 'Saving...' : 'Reopen slot'}
                                </button>
                              </div>
                            ) : (
                              <div className={`p-2.5 rounded-lg border ${style.container}`}>
                                <span className={`text-xs font-semibold ${style.labelText}`}>
                                  {style.label}
                                </span>
                              </div>
                            )}
                          </td>
                        );
                      })}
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
