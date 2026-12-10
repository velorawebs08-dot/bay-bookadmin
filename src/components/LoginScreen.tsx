import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, KeyRound, Mail, ShieldAlert } from 'lucide-react';
import { getSupabase, isSupabaseConfigured } from '../lib/supabase';

interface LoginScreenProps {
  externalError?: string | null;
  onAuthenticated: () => Promise<void>;
}

export const LOGO_URL = 'https://i.postimg.cc/gjndwXs9/image.png';

function extractWaitSeconds(error: { message?: string; status?: number; code?: string }): number | null {
  const msg = error.message ?? '';
  const match = msg.match(/(\d+)\s*seconds?/i);
  if (match) {
    const seconds = Number(match[1]);
    return Number.isFinite(seconds) && seconds > 0 ? seconds : 60;
  }
  if (
    error.status === 429 ||
    error.code === 'over_email_send_rate_limit' ||
    /rate\s*limit|security purposes|try again later|too many requests/i.test(msg)
  ) {
    return 60;
  }
  return null;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  externalError,
  onAuthenticated,
}) => {
  const [step, setStep] = useState<'email' | 'otp'>('email');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const sendInFlightRef = useRef(false);

  const displayedError = error || externalError;

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sendInFlightRef.current || loading) return;

    setError(null);
    setInfo(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Enter your admin email address.');
      return;
    }

    sendInFlightRef.current = true;
    setLoading(true);
    try {
      const sb = getSupabase();
      const { error: otpError } = await sb.auth.signInWithOtp({
        email: trimmedEmail,
        options: { shouldCreateUser: false },
      });
      if (otpError) {
        const waitSeconds = extractWaitSeconds(otpError);
        if (waitSeconds !== null) {
          setResendCooldown(waitSeconds);
          setStep('otp');
          setError(null);
          setInfo(
            `Enter the 6-digit code already sent to ${trimmedEmail}.`
          );
          return;
        }
        setError(otpError.message);
        return;
      }
      setStep('otp');
      setOtp('');
      setResendCooldown(0);
      setInfo(`A 6-digit verification code has been sent to ${trimmedEmail}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send verification code.');
    } finally {
      sendInFlightRef.current = false;
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    setError(null);
    setInfo(null);

    const trimmedEmail = email.trim();
    const token = otp.replace(/\s+/g, '');
    if (token.length !== 6) {
      setError('Enter the 6-digit code from your email.');
      return;
    }

    setLoading(true);
    try {
      const sb = getSupabase();
      const { error: verifyError } = await sb.auth.verifyOtp({
        email: trimmedEmail,
        token,
        type: 'email',
      });

      if (verifyError) {
        setError(verifyError.message);
        return;
      }

      const { data: isAdmin, error: rpcError } = await sb.rpc('is_admin');
      if (rpcError) {
        await sb.auth.signOut();
        setError(rpcError.message);
        return;
      }

      if (!isAdmin) {
        await sb.auth.signOut();
        setStep('email');
        setOtp('');
        setResendCooldown(0);
        setError('This account does not have admin access');
        return;
      }

      await onAuthenticated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (sendInFlightRef.current || loading || resendCooldown > 0) return;

    setError(null);
    setInfo(null);
    sendInFlightRef.current = true;
    setLoading(true);
    try {
      const sb = getSupabase();
      const { error: otpError } = await sb.auth.signInWithOtp({
        email: email.trim(),
        options: { shouldCreateUser: false },
      });
      if (otpError) {
        const waitSeconds = extractWaitSeconds(otpError);
        if (waitSeconds !== null) {
          setResendCooldown(waitSeconds);
          setError(null);
          setInfo(
            `Enter the 6-digit code already sent to ${email.trim()}.`
          );
        } else {
          setError(otpError.message);
        }
      } else {
        setResendCooldown(0);
        setInfo(`A fresh 6-digit code was sent to ${email.trim()}.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to resend code.');
    } finally {
      sendInFlightRef.current = false;
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F7FD] flex flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-[420px] bg-white border border-[#E3E7F2] rounded-xl p-8">
        <div className="flex items-center gap-3 mb-8">
          <img
            src={LOGO_URL}
            alt="BayBook Admin logo"
            referrerPolicy="no-referrer"
            className="w-10 h-10 rounded-lg object-contain border border-[#E3E7F2] bg-white shrink-0"
          />
          <div>
            <h1 className="font-heading text-xl font-semibold text-[#141A3C] leading-tight">
              BayBook Admin
            </h1>
            <p className="text-xs text-[#141A3C]/60">Garage Operations Console</p>
          </div>
        </div>

        {!isSupabaseConfigured ? (
          <div className="border border-rose-200 bg-rose-50 rounded-lg p-4 text-sm text-rose-800 space-y-2">
            <div className="flex items-center gap-2 font-medium">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>Supabase configuration required</span>
            </div>
            <p className="text-xs leading-relaxed text-rose-700">
              Set <code className="font-mono">VITE_SUPABASE_URL</code> and{' '}
              <code className="font-mono">VITE_SUPABASE_ANON_KEY</code> in your environment to
              connect BayBook Admin to your garage database.
            </p>
          </div>
        ) : step === 'email' ? (
          <form onSubmit={handleSendOtp} className="space-y-5">
            <div>
              <h2 className="font-heading text-lg font-semibold text-[#141A3C]">
                Sign in to console
              </h2>
              <p className="text-sm text-[#141A3C]/65 mt-1">
                Enter your registered administrator email to receive a one-time passcode.
              </p>
            </div>

            {displayedError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800"
              >
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{displayedError}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="admin-email"
                className="block text-xs font-medium text-[#141A3C]/80"
              >
                Admin email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#141A3C]/40 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="admin-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="owner@garage.com"
                  className="w-full h-11 pl-10 pr-3.5 text-sm text-[#141A3C] bg-white border border-[#E3E7F2] rounded-lg focus:outline-none focus:border-[#4166E0] focus:ring-2 focus:ring-[#4166E0]/15 transition-colors"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 px-5 rounded-lg bg-[#4166E0] hover:bg-[#3455C7] disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              {loading ? 'Sending code...' : 'Continue with email'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-5">
            <div>
              <button
                type="button"
                onClick={() => {
                  setStep('email');
                  setError(null);
                  setInfo(null);
                  setOtp('');
                  setResendCooldown(0);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4166E0] hover:text-[#3455C7] mb-3 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Change email
              </button>
              <h2 className="font-heading text-lg font-semibold text-[#141A3C]">
                Enter 6-digit code
              </h2>
              <p className="text-sm text-[#141A3C]/65 mt-1">
                Sent to <span className="font-medium text-[#141A3C]">{email.trim()}</span>
              </p>
            </div>

            {displayedError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800"
              >
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{displayedError}</span>
              </div>
            )}

            {info && !displayedError && (
              <div className="p-3 rounded-lg bg-[#F5F7FD] border border-[#E3E7F2] text-xs text-[#141A3C]/80">
                {info}
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="admin-otp"
                className="block text-xs font-medium text-[#141A3C]/80"
              >
                Verification code
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-[#141A3C]/40 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="admin-otp"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  autoComplete="one-time-code"
                  required
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full h-11 pl-10 pr-3.5 font-mono text-base tracking-[0.25em] text-[#141A3C] bg-white border border-[#E3E7F2] rounded-lg focus:outline-none focus:border-[#4166E0] focus:ring-2 focus:ring-[#4166E0]/15 transition-colors tabular-nums"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || otp.length !== 6}
              className="w-full h-11 px-5 rounded-lg bg-[#4166E0] hover:bg-[#3455C7] disabled:opacity-60 text-white text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              {loading ? 'Verifying...' : 'Verify & sign in'}
            </button>

            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-[#141A3C]/55">Didn&apos;t receive the code?</span>
              {resendCooldown > 0 ? (
                <span className="text-xs font-medium text-[#141A3C]/60 tabular-nums">
                  Resend in {resendCooldown} {resendCooldown === 1 ? 'second' : 'seconds'}
                </span>
              ) : (
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleResend}
                  className="text-xs font-medium text-[#4166E0] hover:text-[#3455C7] disabled:opacity-50 cursor-pointer"
                >
                  Resend code
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
