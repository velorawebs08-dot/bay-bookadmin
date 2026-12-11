import React, { useEffect, useState } from 'react';
import { Phone, X, AlertCircle, CheckCircle2, Clock } from 'lucide-react';
import { useRole } from '../context/RoleContext';
import { adminSetStatus, fetchBookingHistory } from '../lib/api';
import {
  formatDateDisplay,
  formatDateTimeIST,
  formatINR,
  formatSlotTime,
  getBookingCarName,
  getBookingCarReg,
  getBookingCustomerEmail,
  getBookingCustomerMobile,
  getBookingCustomerName,
  getStatusBadgeClasses,
  getStatusLabel,
  isRepairService,
  maskEmail,
  maskPhone,
} from '../lib/formatters';
import type { Booking, BookingHistoryEntry, BookingStatus } from '../types/database';

interface BookingDetailsDrawerProps {
  booking: Booking | null;
  onClose: () => void;
  onStatusUpdated: () => Promise<void>;
}

const NEXT_STATUS_ACTIONS: Partial<Record<BookingStatus, BookingStatus[]>> = {
  booked: ['confirmed', 'arrived', 'cancelled'],
  confirmed: ['arrived', 'cancelled'],
  arrived: ['servicing'],
  servicing: ['washing', 'ready'],
  washing: ['ready'],
  ready: ['completed'],
};

const ACTION_BUTTON_LABEL: Record<BookingStatus, string> = {
  booked: 'Booked',
  confirmed: 'Mark Confirmed',
  arrived: 'Mark Arrived',
  servicing: 'Start Servicing',
  washing: 'Move to Washing',
  ready: 'Mark Ready',
  completed: 'Complete Booking',
  cancelled: 'Cancel Booking',
};

export const BookingDetailsDrawer: React.FC<BookingDetailsDrawerProps> = ({
  booking,
  onClose,
  onStatusUpdated,
}) => {
  const { isViewer, showDemoToast, getWriteErrorMessage } = useRole();
  const [history, setHistory] = useState<BookingHistoryEntry[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const [pendingAction, setPendingAction] = useState<'cancelled' | 'completed' | null>(null);
  const [finalPriceInput, setFinalPriceInput] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    setPendingAction(null);
    setActionError(null);
    if (!booking) {
      setHistory([]);
      return;
    }

    const defaultPrice = booking.price_inr ?? booking.services?.price_inr ?? '';
    setFinalPriceInput(defaultPrice !== '' ? String(defaultPrice) : '');

    let cancelled = false;
    setHistoryLoading(true);
    setHistoryError(null);

    fetchBookingHistory(booking.id)
      .then((rows) => {
        if (!cancelled) setHistory(rows);
      })
      .catch((err) => {
        if (!cancelled) {
          setHistoryError(err instanceof Error ? err.message : 'Unable to load timeline.');
        }
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [booking]);

  if (!booking) return null;

  const customerName = getBookingCustomerName(booking);
  const rawCustomerMobile = getBookingCustomerMobile(booking);
  const rawCustomerEmail = getBookingCustomerEmail(booking);
  const customerMobile = isViewer ? maskPhone(rawCustomerMobile) : rawCustomerMobile;
  const customerEmail = isViewer ? maskEmail(rawCustomerEmail) : rawCustomerEmail;
  const carName = getBookingCarName(booking);
  const carReg = getBookingCarReg(booking);
  const isRepair = isRepairService(booking);
  const availableActions = NEXT_STATUS_ACTIONS[booking.status] ?? [];
  const displayedPrice = booking.price_inr ?? booking.services?.price_inr ?? 0;

  const executeStatusChange = async (nextStatus: BookingStatus, price?: number | null) => {
    if (isViewer) {
      showDemoToast('Read only in demo');
      return;
    }
    setSubmitting(true);
    setActionError(null);
    try {
      await adminSetStatus({
        bookingId: booking.id,
        status: nextStatus,
        price: price ?? null,
      });
      setPendingAction(null);
      await onStatusUpdated();
      const updatedHistory = await fetchBookingHistory(booking.id);
      setHistory(updatedHistory);
    } catch (err) {
      setActionError(getWriteErrorMessage(err, 'Status update failed.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleActionClick = (nextStatus: BookingStatus) => {
    if (isViewer) {
      showDemoToast('Read only in demo');
      return;
    }
    setActionError(null);
    if (nextStatus === 'cancelled') {
      setPendingAction('cancelled');
      return;
    }
    if (nextStatus === 'completed') {
      const defaultPrice = booking.price_inr ?? booking.services?.price_inr ?? 0;
      setFinalPriceInput(defaultPrice > 0 ? String(defaultPrice) : '');
      setPendingAction('completed');
      return;
    }
    executeStatusChange(nextStatus, null);
  };

  const handleConfirmPending = () => {
    if (isViewer) {
      showDemoToast('Read only in demo');
      return;
    }
    if (pendingAction === 'cancelled') {
      executeStatusChange('cancelled', null);
      return;
    }
    if (pendingAction === 'completed') {
      if (isRepair) {
        const parsed = Number(finalPriceInput);
        if (!Number.isFinite(parsed) || parsed <= 0) {
          setActionError('Enter a valid final Repair price in ₹.');
          return;
        }
        executeStatusChange('completed', parsed);
      } else {
        const priceToSend =
          booking.price_inr ?? booking.services?.price_inr ?? null;
        executeStatusChange('completed', priceToSend);
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#141A3C]/35"
      role="dialog"
      aria-modal="true"
      aria-label={`Booking ${booking.code} details`}
    >
      <div className="flex-1" onClick={onClose} />
      <aside className="w-full max-w-lg bg-white h-full border-l border-[#E3E7F2] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E3E7F2]">
          <div>
            <p className="text-xs text-[#141A3C]/60">Booking details</p>
            <div className="flex items-center gap-2.5 mt-0.5">
              <h2 className="font-heading text-lg font-semibold text-[#141A3C] font-mono tabular-nums">
                {booking.code}
              </h2>
              <span
                className={`inline-flex items-center px-2 py-0.5 text-xs font-medium rounded border ${getStatusBadgeClasses(
                  booking.status
                )}`}
              >
                {getStatusLabel(booking.status)}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="p-2 rounded-lg text-[#141A3C]/60 hover:text-[#141A3C] hover:bg-[#F5F7FD] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {actionError && (
            <div className="flex items-start gap-2.5 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{actionError}</span>
            </div>
          )}

          {/* Primary details grid */}
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 pb-6 border-b border-[#E3E7F2]">
            <div>
              <dt className="text-xs text-[#141A3C]/55">Date</dt>
              <dd className="text-sm font-medium text-[#141A3C] mt-0.5 tabular-nums">
                {formatDateDisplay(booking.booking_date)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#141A3C]/55">Time slot & Bay</dt>
              <dd className="text-sm font-medium text-[#141A3C] mt-0.5 tabular-nums">
                {formatSlotTime(booking.slot_time)} · Bay {booking.bay_id}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#141A3C]/55">Vehicle</dt>
              <dd className="text-sm font-medium text-[#141A3C] mt-0.5">{carName}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#141A3C]/55">Registration</dt>
              <dd className="text-sm font-medium font-mono text-[#141A3C] mt-0.5 tabular-nums">
                {carReg}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#141A3C]/55">Service</dt>
              <dd className="text-sm font-medium text-[#141A3C] mt-0.5">
                {booking.services?.name ?? '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#141A3C]/55">Price</dt>
              <dd className="text-sm font-semibold text-[#141A3C] mt-0.5 tabular-nums">
                {displayedPrice ? formatINR(displayedPrice) : '—'}
              </dd>
            </div>
          </dl>

          {/* Customer info */}
          <div className="pb-6 border-b border-[#E3E7F2] space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-xs text-[#141A3C]/55">Customer</p>
                <p className="text-sm font-semibold text-[#141A3C] mt-0.5">
                  {customerName}
                  {!booking.user_id && (
                    <span className="ml-2 text-xs font-normal text-[#141A3C]/55">
                      · Walk-in
                    </span>
                  )}
                </p>
                {customerEmail && (
                  <p className="text-xs text-[#141A3C]/65 mt-0.5">{customerEmail}</p>
                )}
              </div>
              {customerMobile &&
                (isViewer ? (
                  <button
                    type="button"
                    disabled
                    title="Read only in demo"
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#E3E7F2] bg-[#F5F7FD] text-xs font-medium text-[#141A3C]/65 opacity-75 cursor-not-allowed whitespace-nowrap shrink-0"
                  >
                    <Phone className="w-3.5 h-3.5 text-[#4166E0]/60" />
                    <span className="tabular-nums">{customerMobile}</span>
                  </button>
                ) : (
                  <a
                    href={`tel:${rawCustomerMobile}`}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#E3E7F2] bg-[#F5F7FD] hover:bg-[#E3E7F2]/60 text-xs font-medium text-[#141A3C] transition-colors whitespace-nowrap shrink-0"
                  >
                    <Phone className="w-3.5 h-3.5 text-[#4166E0]" />
                    <span className="tabular-nums">{customerMobile}</span>
                  </a>
                ))}
            </div>
          </div>

          {/* Cancellation metadata if cancelled */}
          {booking.status === 'cancelled' && (
            <div className="p-4 rounded-lg bg-rose-50/70 border border-rose-200 space-y-2">
              <p className="text-xs font-semibold text-rose-900">Cancellation Details</p>
              <dl className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <dt className="text-rose-700/80">Reason</dt>
                  <dd className="text-rose-950 font-medium mt-0.5">
                    {booking.cancel_reason || 'No reason provided'}
                  </dd>
                </div>
                <div>
                  <dt className="text-rose-700/80">Cancelled via</dt>
                  <dd className="text-rose-950 font-medium mt-0.5">
                    {booking.cancelled_via || '—'}
                  </dd>
                </div>
                {booking.cancel_note && (
                  <div className="col-span-2">
                    <dt className="text-rose-700/80">Note</dt>
                    <dd className="text-rose-950 mt-0.5">{booking.cancel_note}</dd>
                  </div>
                )}
                {booking.cancelled_at && (
                  <div className="col-span-2">
                    <dt className="text-rose-700/80">Cancelled at</dt>
                    <dd className="text-rose-950 mt-0.5 tabular-nums">
                      {formatDateTimeIST(booking.cancelled_at)}
                    </dd>
                  </div>
                )}
              </dl>
            </div>
          )}

          {/* Status actions */}
          {availableActions.length > 0 && (
            <div className="pb-6 border-b border-[#E3E7F2] space-y-3">
              <p className="text-xs font-medium text-[#141A3C]/70">Update status</p>

              {pendingAction ? (
                <div className="p-4 rounded-lg bg-[#F5F7FD] border border-[#E3E7F2] space-y-3">
                  {pendingAction === 'cancelled' ? (
                    <p className="text-sm font-medium text-[#141A3C]">
                      Cancel booking <span className="font-mono">{booking.code}</span>? This
                      action cannot be undone.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#4166E0] shrink-0 mt-0.5" />
                        <p className="text-sm font-medium text-[#141A3C]">
                          Confirm completion for{' '}
                          <span className="font-mono">{booking.code}</span>
                        </p>
                      </div>
                      {isRepair ? (
                        <div className="space-y-1">
                          <label
                            htmlFor="repair-final-price"
                            className="block text-xs font-medium text-[#141A3C]/80"
                          >
                            Final Repair price (₹)
                          </label>
                          <input
                            id="repair-final-price"
                            type="number"
                            min={1}
                            step={1}
                            value={finalPriceInput}
                            onChange={(e) => setFinalPriceInput(e.target.value)}
                            placeholder="Enter final amount in ₹"
                            className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white border border-[#E3E7F2] rounded-lg focus:outline-none focus:border-[#4166E0]"
                          />
                        </div>
                      ) : (
                        <p className="text-xs text-[#141A3C]/70">
                          Final service charge:{' '}
                          <span className="font-semibold text-[#141A3C] tabular-nums">
                            {formatINR(displayedPrice)}
                          </span>
                        </p>
                      )}
                    </div>
                  )}

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      disabled={isViewer || submitting}
                      title={isViewer ? 'Read only in demo' : undefined}
                      onClick={handleConfirmPending}
                      className={`px-4 py-2 rounded-lg text-xs font-medium text-white transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap ${
                        pendingAction === 'cancelled'
                          ? 'bg-rose-600 hover:bg-rose-700'
                          : 'bg-[#4166E0] hover:bg-[#3455C7]'
                      }`}
                    >
                      {submitting
                        ? 'Updating...'
                        : pendingAction === 'cancelled'
                          ? 'Confirm cancellation'
                          : 'Confirm completion'}
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => {
                        setPendingAction(null);
                        setActionError(null);
                      }}
                      className="px-4 py-2 rounded-lg text-xs font-medium text-[#141A3C]/80 bg-white border border-[#E3E7F2] hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Keep current
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {availableActions.map((statusOption) => {
                    const isCancel = statusOption === 'cancelled';
                    return (
                      <button
                        key={statusOption}
                        type="button"
                        disabled={isViewer || submitting}
                        title={isViewer ? 'Read only in demo' : undefined}
                        onClick={() => handleActionClick(statusOption)}
                        className={`px-4 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap ${
                          isCancel
                            ? 'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                            : 'bg-[#4166E0] hover:bg-[#3455C7] text-white'
                        }`}
                      >
                        {ACTION_BUTTON_LABEL[statusOption]}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Timeline from booking_history */}
          <div className="space-y-3">
            <h3 className="font-heading text-sm font-semibold text-[#141A3C]">
              Status timeline
            </h3>
            {historyLoading ? (
              <div className="space-y-2.5">
                <div className="h-10 rounded-lg bg-[#F5F7FD] animate-pulse" />
                <div className="h-10 rounded-lg bg-[#F5F7FD] animate-pulse" />
              </div>
            ) : historyError ? (
              <p className="text-xs text-rose-700">{historyError}</p>
            ) : history.length === 0 ? (
              <p className="text-xs text-[#141A3C]/55">
                Created on {formatDateTimeIST(booking.created_at)} · No status history entries
                recorded yet.
              </p>
            ) : (
              <ol className="space-y-3">
                {history.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex items-center justify-between gap-3 py-2 border-b border-[#E3E7F2]/70 last:border-b-0"
                  >
                    <div className="flex items-center gap-2.5">
                      <Clock className="w-3.5 h-3.5 text-[#4166E0] shrink-0" />
                      <span className="text-sm font-medium text-[#141A3C]">
                        {getStatusLabel(entry.status)}
                      </span>
                    </div>
                    <span className="text-xs text-[#141A3C]/60 tabular-nums">
                      {formatDateTimeIST(entry.changed_at)}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
};
