import React, { useMemo, useState } from 'react';
import { Bell, Check, CheckCheck, Phone } from 'lucide-react';
import { useRole } from '../context/RoleContext';
import { adminMarkRead, adminResolveHelp } from '../lib/api';
import {
  formatDateTimeIST,
  getBookingCarName,
  getBookingCarReg,
  getBookingCustomerMobile,
  getBookingCustomerName,
} from '../lib/formatters';
import type { Booking, HelpRequest, NotificationItem, NotificationType } from '../types/database';

interface AlertsSectionProps {
  notifications: NotificationItem[];
  helpRequests: HelpRequest[];
  bookings: Booking[];
  onSelectBooking: (booking: Booking) => void;
  onRefreshNotifications: () => Promise<void>;
  onRefreshHelp: () => Promise<void>;
}

const NOTIF_LABEL: Record<NotificationType, string> = {
  new_booking: 'New booking',
  cancellation: 'Cancellation',
  help: 'Help request',
};

const NOTIF_STYLE: Record<NotificationType, string> = {
  new_booking: 'bg-[#EFF3FF] text-[#4166E0] border-[#D6E0FA]',
  cancellation: 'bg-rose-50 text-rose-700 border-rose-200',
  help: 'bg-amber-50 text-amber-800 border-amber-200',
};

export const AlertsSection: React.FC<AlertsSectionProps> = ({
  notifications,
  helpRequests,
  bookings,
  onSelectBooking,
  onRefreshNotifications,
  onRefreshHelp,
}) => {
  const { isViewer, showDemoToast, getWriteErrorMessage } = useRole();
  const [markingRead, setMarkingRead] = useState(false);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [showResolvedHelp, setShowResolvedHelp] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const bookingsById = useMemo(() => {
    const map = new Map<string, Booking>();
    for (const b of bookings) map.set(b.id, b);
    return map;
  }, [bookings]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.is_read).length,
    [notifications]
  );

  const visibleHelpRequests = useMemo(() => {
    if (showResolvedHelp) return helpRequests;
    return helpRequests.filter((h) => !h.resolved);
  }, [helpRequests, showResolvedHelp]);

  const handleMarkAllRead = async () => {
    if (isViewer) {
      showDemoToast('Read only in demo');
      return;
    }
    setMarkingRead(true);
    setError(null);
    try {
      await adminMarkRead();
      await onRefreshNotifications();
    } catch (err) {
      setError(getWriteErrorMessage(err, 'Unable to mark notifications read.'));
    } finally {
      setMarkingRead(false);
    }
  };

  const handleResolveHelp = async (helpId: string) => {
    if (isViewer) {
      showDemoToast('Read only in demo');
      return;
    }
    setResolvingId(helpId);
    setError(null);
    try {
      await adminResolveHelp(helpId);
      await onRefreshHelp();
    } catch (err) {
      setError(getWriteErrorMessage(err, 'Unable to resolve help request.'));
    } finally {
      setResolvingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
        {/* Notifications */}
        <section className="bg-white border border-[#E3E7F2] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E3E7F2] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#4166E0]" />
              <h2 className="font-heading text-base font-semibold text-[#141A3C]">
                Notifications
              </h2>
              {unreadCount > 0 && (
                <span className="text-xs font-semibold text-[#4166E0] tabular-nums">
                  · {unreadCount} unread
                </span>
              )}
            </div>
            <button
              type="button"
              disabled={isViewer || markingRead || unreadCount === 0}
              title={isViewer ? 'Read only in demo' : undefined}
              onClick={handleMarkAllRead}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E3E7F2] bg-[#F5F7FD] hover:bg-[#E3E7F2]/60 disabled:opacity-50 disabled:cursor-not-allowed text-xs font-medium text-[#141A3C] transition-colors cursor-pointer whitespace-nowrap"
            >
              <CheckCheck className="w-3.5 h-3.5 text-[#4166E0]" />
              {markingRead ? 'Marking...' : 'Mark all read'}
            </button>
          </div>

          {notifications.length === 0 ? (
            <div className="px-5 py-12 text-center text-sm text-[#141A3C]/60">
              No notifications yet.
            </div>
          ) : (
            <ul className="divide-y divide-[#E3E7F2]">
              {notifications.map((n) => {
                const booking = n.booking_id ? bookingsById.get(n.booking_id) : undefined;
                return (
                  <li
                    key={n.id}
                    onClick={() => booking && onSelectBooking(booking)}
                    className={`p-4 flex items-start justify-between gap-4 transition-colors ${
                      booking ? 'hover:bg-[#F5F7FD]/80 cursor-pointer' : ''
                    } ${!n.is_read ? 'bg-[#F5F7FD]/55' : 'bg-white'}`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded border ${
                            NOTIF_STYLE[n.type] ??
                            'bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          {NOTIF_LABEL[n.type] ?? n.type}
                        </span>
                        {!n.is_read && (
                          <span className="text-[11px] font-semibold text-[#4166E0]">
                            Unread
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-medium text-[#141A3C] truncate">
                        {booking ? getBookingCustomerName(booking) : 'Customer update'}
                      </p>
                      <p className="text-xs text-[#141A3C]/70 tabular-nums">
                        {booking
                          ? `${getBookingCarReg(booking)} · ${getBookingCarName(booking)} · ${booking.code}`
                          : 'Booking details unavailable'}
                      </p>
                    </div>
                    <span className="text-xs text-[#141A3C]/50 tabular-nums shrink-0">
                      {formatDateTimeIST(n.created_at)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Help Requests */}
        <section className="bg-white border border-[#E3E7F2] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E3E7F2] flex items-center justify-between gap-3">
            <h2 className="font-heading text-base font-semibold text-[#141A3C]">
              Help requests
            </h2>
            <div className="inline-flex items-center gap-1 p-0.5 bg-[#F5F7FD] border border-[#E3E7F2] rounded-lg">
              <button
                type="button"
                onClick={() => setShowResolvedHelp(false)}
                className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
                  !showResolvedHelp
                    ? 'bg-white text-[#141A3C] border border-[#E3E7F2]'
                    : 'text-[#141A3C]/65'
                }`}
              >
                Open
              </button>
              <button
                type="button"
                onClick={() => setShowResolvedHelp(true)}
                className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
                  showResolvedHelp
                    ? 'bg-white text-[#141A3C] border border-[#E3E7F2]'
                    : 'text-[#141A3C]/65'
                }`}
              >
                All
              </button>
            </div>
          </div>

          {visibleHelpRequests.length === 0 ? (
            <div className="px-5 py-12 text-center text-sm text-[#141A3C]/60">
              {showResolvedHelp
                ? 'No help requests recorded.'
                : 'No open help requests.'}
            </div>
          ) : (
            <ul className="divide-y divide-[#E3E7F2]">
              {visibleHelpRequests.map((req) => {
                const booking = bookingsById.get(req.booking_id);
                const mobile = booking ? getBookingCustomerMobile(booking) : '';
                return (
                  <li key={req.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium text-[#141A3C]">
                          {booking ? getBookingCustomerName(booking) : 'Customer'}
                        </p>
                        <p className="text-xs text-[#141A3C]/65 mt-0.5 tabular-nums">
                          {booking
                            ? `${getBookingCarReg(booking)} · ${getBookingCarName(booking)} · ${booking.code}`
                            : 'Booking linked'}
                        </p>
                      </div>
                      <span className="text-xs text-[#141A3C]/50 tabular-nums shrink-0">
                        {formatDateTimeIST(req.created_at)}
                      </span>
                    </div>

                    <p className="text-xs text-[#141A3C]/85 bg-[#F5F7FD] border border-[#E3E7F2] rounded-lg p-3">
                      {req.message}
                    </p>

                    <div className="flex items-center gap-2">
                      {mobile &&
                        (isViewer ? (
                          <button
                            type="button"
                            disabled
                            title="Read only in demo"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E3E7F2] bg-[#F5F7FD] text-xs font-medium text-[#141A3C]/55 opacity-70 cursor-not-allowed"
                          >
                            <Phone className="w-3.5 h-3.5 text-[#4166E0]/60" />
                            Call
                          </button>
                        ) : (
                          <a
                            href={`tel:${mobile}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E3E7F2] bg-white hover:bg-[#F5F7FD] text-xs font-medium text-[#141A3C]"
                          >
                            <Phone className="w-3.5 h-3.5 text-[#4166E0]" />
                            Call
                          </a>
                        ))}
                      {!req.resolved ? (
                        <button
                          type="button"
                          disabled={isViewer || resolvingId === req.id}
                          title={isViewer ? 'Read only in demo' : undefined}
                          onClick={() => handleResolveHelp(req.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#4166E0] hover:bg-[#3455C7] disabled:opacity-50 disabled:cursor-not-allowed text-xs font-medium text-white cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          {resolvingId === req.id ? 'Resolving...' : 'Resolved'}
                        </button>
                      ) : (
                        <span className="text-xs font-medium text-emerald-700">
                          Resolved
                        </span>
                      )}
                      {booking && (
                        <button
                          type="button"
                          onClick={() => onSelectBooking(booking)}
                          className="ml-auto text-xs font-medium text-[#4166E0] hover:underline cursor-pointer"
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
        </section>
      </div>
    </div>
  );
};
