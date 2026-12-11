import React, { useEffect, useState } from 'react';
import { LogOut, Check, User } from 'lucide-react';
import { useRole } from '../context/RoleContext';
import { adminSetBayActive, adminUpdatePrice } from '../lib/api';
import { formatINR, maskPhone } from '../lib/formatters';
import type { Bay, Profile, Service } from '../types/database';

interface SettingsSectionProps {
  services: Service[];
  bays: Bay[];
  adminEmail: string | null;
  adminProfile: Profile | null;
  onRefreshConfig: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export const SettingsSection: React.FC<SettingsSectionProps> = ({
  services,
  bays,
  adminEmail,
  adminProfile,
  onRefreshConfig,
  onSignOut,
}) => {
  const { isViewer, showDemoToast, getWriteErrorMessage } = useRole();
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});
  const [savingServiceId, setSavingServiceId] = useState<string | null>(null);
  const [savedServiceId, setSavedServiceId] = useState<string | null>(null);
  const [togglingBayId, setTogglingBayId] = useState<string | number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const drafts: Record<string, string> = {};
    for (const s of services) {
      drafts[s.id] = String(s.price_inr);
    }
    setPriceDrafts(drafts);
  }, [services]);

  const handleSavePrice = async (service: Service) => {
    if (isViewer) {
      showDemoToast('Read only in demo');
      return;
    }
    const raw = priceDrafts[service.id] ?? '';
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < 0) {
      setError(`Enter a valid price in ₹ for ${service.name}.`);
      return;
    }

    setError(null);
    setSavingServiceId(service.id);
    try {
      await adminUpdatePrice(service.id, parsed);
      await onRefreshConfig();
      setSavedServiceId(service.id);
      window.setTimeout(() => {
        setSavedServiceId((prev) => (prev === service.id ? null : prev));
      }, 2000);
    } catch (err) {
      setError(getWriteErrorMessage(err, 'Unable to update service price.'));
    } finally {
      setSavingServiceId(null);
    }
  };

  const handleToggleBay = async (bay: Bay) => {
    if (isViewer) {
      showDemoToast('Read only in demo');
      return;
    }
    setError(null);
    setTogglingBayId(bay.id);
    try {
      await adminSetBayActive(bay.id, !bay.is_active);
      await onRefreshConfig();
    } catch (err) {
      setError(getWriteErrorMessage(err, 'Unable to update bay status.'));
    } finally {
      setTogglingBayId(null);
    }
  };

  const orderedBays = [...bays].sort((a, b) => Number(a.id) - Number(b.id));

  return (
    <div className="space-y-6 max-w-4xl">
      {error && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
          {error}
        </div>
      )}

      {/* Service prices */}
      <section className="bg-white border border-[#E3E7F2] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E3E7F2]">
          <h2 className="font-heading text-base font-semibold text-[#141A3C]">
            Service prices
          </h2>
          <p className="text-xs text-[#141A3C]/60 mt-0.5">
            Update standard pricing in ₹ for garage services.
          </p>
        </div>

        {services.length === 0 ? (
          <div className="px-5 py-8 text-sm text-[#141A3C]/60">No services found.</div>
        ) : (
          <div className="divide-y divide-[#E3E7F2]">
            {services.map((service) => {
              const draft = priceDrafts[service.id] ?? String(service.price_inr);
              const changed = Number(draft) !== service.price_inr;
              const isSaving = savingServiceId === service.id;
              const justSaved = savedServiceId === service.id;

              return (
                <div
                  key={service.id}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-medium text-[#141A3C]">{service.name}</p>
                    <p className="text-xs text-[#141A3C]/55 tabular-nums">
                      Current: {formatINR(service.price_inr)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-[#141A3C]/55">
                        ₹
                      </span>
                      <input
                        type="number"
                        min={0}
                        step={1}
                        aria-label={`Price for ${service.name}`}
                        disabled={isViewer}
                        title={isViewer ? 'Read only in demo' : undefined}
                        value={draft}
                        onChange={(e) =>
                          setPriceDrafts((prev) => ({
                            ...prev,
                            [service.id]: e.target.value,
                          }))
                        }
                        className="w-32 h-9 pl-7 pr-3 text-sm font-mono tabular-nums bg-white border border-[#E3E7F2] rounded-lg text-[#141A3C] focus:outline-none focus:border-[#4166E0] disabled:bg-[#F5F7FD] disabled:text-[#141A3C]/60 disabled:cursor-not-allowed"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={isViewer || isSaving || !changed}
                      title={isViewer ? 'Read only in demo' : undefined}
                      onClick={() => handleSavePrice(service)}
                      className="h-9 px-4 rounded-lg bg-[#4166E0] hover:bg-[#3455C7] disabled:opacity-45 disabled:cursor-not-allowed text-xs font-medium text-white transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5"
                    >
                      {justSaved ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          Saved
                        </>
                      ) : isSaving ? (
                        'Saving...'
                      ) : (
                        'Save'
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Bay controls */}
      <section className="bg-white border border-[#E3E7F2] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E3E7F2]">
          <h2 className="font-heading text-base font-semibold text-[#141A3C]">
            Garage bays
          </h2>
          <p className="text-xs text-[#141A3C]/60 mt-0.5">
            Turn individual service bays on or off.
          </p>
        </div>

        {orderedBays.length === 0 ? (
          <div className="px-5 py-8 text-sm text-[#141A3C]/60">No bays configured.</div>
        ) : (
          <div className="divide-y divide-[#E3E7F2]">
            {orderedBays.map((bay) => {
              const busy = togglingBayId === bay.id;
              return (
                <div
                  key={String(bay.id)}
                  className="px-5 py-3.5 flex items-center justify-between gap-4"
                >
                  <div>
                    <p className="text-sm font-medium text-[#141A3C]">Bay {bay.id}</p>
                    <p className="text-xs text-[#141A3C]/60">
                      {bay.is_active ? 'Active · Accepting bookings' : 'Inactive · Disabled'}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={bay.is_active}
                    disabled={isViewer || busy}
                    title={isViewer ? 'Read only in demo' : undefined}
                    onClick={() => handleToggleBay(bay)}
                    className={`px-4 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap ${
                      bay.is_active
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                        : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {busy ? 'Updating...' : bay.is_active ? 'Active · Turn off' : 'Inactive · Turn on'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Admin profile & Sign out */}
      <section className="bg-white border border-[#E3E7F2] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-full bg-[#F5F7FD] border border-[#E3E7F2] flex items-center justify-center shrink-0">
            <User className="w-5 h-5 text-[#4166E0]" />
          </div>
          <div>
            <p className="text-sm font-semibold text-[#141A3C]">
              {isViewer
                ? 'Demo Viewer'
                : adminProfile?.full_name || 'Garage Administrator'}
            </p>
            <p className="text-xs text-[#141A3C]/65">
              {adminEmail || adminProfile?.email || 'Signed in'}
              {!isViewer && adminProfile?.mobile ? ` · ${adminProfile.mobile}` : ''}
              {isViewer && adminProfile?.mobile ? ` · ${maskPhone(adminProfile.mobile)}` : ''}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-medium text-rose-700 transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto"
        >
          <LogOut className="w-3.5 h-3.5" />
          Log out
        </button>
      </section>
    </div>
  );
};
