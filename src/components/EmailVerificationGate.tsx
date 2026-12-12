import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  LogOut,
  Mail,
  RefreshCw,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatCountdownMmSs } from '../utils/authActionLinks';
import { BrandMartLogo } from './BrandIcons';

export const EmailVerificationGate: React.FC = () => {
  const {
    unverifiedUserEmail,
    emailVerificationCooldownUntilMs,
    emailVerificationExpiresAtMs,
    resendFirebaseVerificationEmail,
    refreshFirebaseEmailVerification,
    verifyEmailCode,
    logoutDemoUser,
    cancelEmailVerification,
  } = useStore();

  const [otpCode, setOtpCode] = useState('');
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [cooldownLeft, setCooldownLeft] = useState(0);
  const [linkRemainingMs, setLinkRemainingMs] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const syncCooldown = () => {
      const remaining = Math.max(
        0,
        Math.ceil((emailVerificationCooldownUntilMs - Date.now()) / 1000)
      );
      setCooldownLeft(remaining);
    };
    syncCooldown();
    if (emailVerificationCooldownUntilMs <= Date.now()) return;
    const timer = window.setInterval(syncCooldown, 500);
    return () => window.clearInterval(timer);
  }, [emailVerificationCooldownUntilMs]);

  useEffect(() => {
    if (!emailVerificationExpiresAtMs) {
      setLinkRemainingMs(null);
      return;
    }
    const syncExpiry = () => {
      setLinkRemainingMs(Math.max(0, emailVerificationExpiresAtMs - Date.now()));
    };
    syncExpiry();
    const timer = window.setInterval(syncExpiry, 500);
    return () => window.clearInterval(timer);
  }, [emailVerificationExpiresAtMs]);

  const isLinkExpired = linkRemainingMs !== null && linkRemainingMs <= 0;
  const cleanOtpDigits = otpCode.replace(/\D/g, '').slice(0, 6);

  const handleSubmitOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (verifyingOtp || checking || resending || removing) return;
    setError(null);
    setNotice(null);

    if (cleanOtpDigits.length !== 6) {
      setError('Please enter the 6-digit verification code from your email.');
      return;
    }

    setVerifyingOtp(true);
    try {
      const res = await verifyEmailCode(cleanOtpDigits);
      if (!res.ok) {
        setError(res.error || 'Could not verify that code. Please check and try again.');
      }
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleCheckVerified = async () => {
    if (checking || verifyingOtp || resending || removing) return;
    setError(null);
    setNotice(null);
    setChecking(true);
    try {
      const res = await refreshFirebaseEmailVerification();
      if (!res.ok) {
        setError(
          isLinkExpired
            ? 'Your 5-minute verification code/link has expired. Please click "Resend Verification Email" to receive a new email.'
            : res.error ||
                'Your email is not verified yet. Enter the 6-digit OTP or click the verification button in your email first.'
        );
      }
    } finally {
      setChecking(false);
    }
  };

  const handleResend = async () => {
    if (resending || verifyingOtp || checking || removing || cooldownLeft > 0) return;
    setError(null);
    setNotice(null);
    setResending(true);
    try {
      const res = await resendFirebaseVerificationEmail();
      if (!res.ok) {
        setError(res.error || 'Could not resend verification email right now.');
      } else {
        setOtpCode('');
        setNotice(
          `A fresh 6-digit verification code and email link have been sent to ${
            unverifiedUserEmail || 'your email'
          } (expires in 5 minutes). Please check Inbox and Spam/Junk.`
        );
      }
    } finally {
      setResending(false);
    }
  };

  const handleDeleteUnverified = async () => {
    if (removing || verifyingOtp || checking || resending) return;
    setError(null);
    setNotice(null);
    setRemoving(true);
    try {
      await cancelEmailVerification();
    } finally {
      setRemoving(false);
    }
  };

  return (
    <div
      className="relative z-10 min-h-[100dvh] flex flex-col items-center justify-center px-4 py-8 sm:py-12"
      role="region"
      aria-label="Email Verification Required"
    >
      <div className="w-full max-w-md rounded-2xl sm:rounded-3xl border border-accent/45 bg-white/95 dark:bg-[var(--bg-input)]/95 backdrop-blur-xl shadow-2xl p-6 sm:p-7 space-y-5">
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2.5">
            <BrandMartLogo iconClassName="w-9 h-9" />
            <span className="font-display text-lg font-bold tracking-tight">
              <span className="text-[var(--text-main)]">Arefin </span>
              <span className="text-accent">Mart</span>
            </span>
          </div>
          <span className="px-2.5 py-1 rounded-lg border border-amber-500/45 bg-amber-500/10 text-[11px] font-semibold text-amber-500 inline-flex items-center gap-1">
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Verification Required</span>
          </span>
        </div>

        <div className="flex flex-col items-center text-center space-y-2.5">
          <div className="w-14 h-14 rounded-2xl border border-accent/45 bg-accent/10 flex items-center justify-center text-accent dark:text-accent-bright shadow-[0_0_24px_-6px_rgba(var(--accent-rgb),0.45)]">
            <Mail className="w-7 h-7" />
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[var(--text-main)]">
            Verify Your Email Address
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
            Enter the 6-digit verification code or click the button in the email sent to{' '}
            <span className="text-accent dark:text-accent-bright font-semibold break-all">
              {unverifiedUserEmail}
            </span>
            .
          </p>
        </div>

        <form onSubmit={(e) => void handleSubmitOtp(e)} className="space-y-3" noValidate>
          <div>
            <label
              htmlFor="gate-email-otp"
              className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
            >
              6-Digit Verification Code
            </label>
            <input
              id="gate-email-otp"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={cleanOtpDigits}
              onChange={(e) => {
                setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                if (error) setError(null);
              }}
              placeholder="000000"
              className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-[var(--bg-card)] dark:bg-[#070304] border border-[var(--border-subtle)] text-center font-mono-num text-xl font-bold tracking-[0.35em] text-[var(--text-main)] focus:outline-none focus:border-accent"
            />
          </div>

          <button
            type="submit"
            disabled={verifyingOtp || checking || resending || removing || cleanOtpDigits.length !== 6}
            className="w-full min-h-[46px] py-2.5 px-4 rounded-xl text-sm font-semibold text-[var(--accent-cta-text)] cta-glow-red inline-flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <CheckCircle2 className={`w-4 h-4 ${verifyingOtp ? 'animate-pulse' : ''}`} />
            <span>{verifyingOtp ? 'Verifying Code...' : 'Verify 6-Digit Code'}</span>
          </button>
        </form>

        {linkRemainingMs !== null && (
          <div
            className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-xs ${
              isLinkExpired
                ? 'border-rose-500/40 bg-rose-500/10 text-rose-500'
                : 'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400'
            }`}
          >
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isLinkExpired
                  ? 'Verification code/link expired (5-minute limit)'
                  : 'Code & link expire in'}
              </span>
            </span>
            <span className="font-mono-num font-bold">
              {isLinkExpired ? 'Resend Required' : formatCountdownMmSs(linkRemainingMs)}
            </span>
          </div>
        )}

        {notice && (
          <p
            role="status"
            className="text-xs font-medium text-emerald-500 bg-emerald-500/10 border border-emerald-500/35 rounded-xl px-3.5 py-2.5 leading-relaxed"
          >
            {notice}
          </p>
        )}

        {error && (
          <p
            role="alert"
            className="text-xs font-medium text-rose-500 bg-rose-500/10 border border-rose-500/35 rounded-xl px-3.5 py-2.5 leading-relaxed"
          >
            {error}
          </p>
        )}

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => void handleCheckVerified()}
            disabled={checking || verifyingOtp || resending || removing}
            className="w-full min-h-[44px] py-2.5 px-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-accent text-xs sm:text-sm font-semibold text-[var(--text-main)] inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
          >
            <CheckCircle2 className={`w-4 h-4 ${checking ? 'animate-pulse' : ''}`} />
            <span>{checking ? 'Checking Verification...' : "I've Verified via Email Link"}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleResend()}
            disabled={resending || verifyingOtp || checking || removing || cooldownLeft > 0}
            className="w-full min-h-[44px] py-2.5 px-4 rounded-xl border border-accent/45 bg-accent/10 text-xs sm:text-sm font-semibold text-accent dark:text-accent-bright hover:bg-accent/20 inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-55 disabled:cursor-not-allowed"
          >
            <RefreshCw className={`w-4 h-4 ${resending ? 'animate-spin' : ''}`} />
            <span>
              {resending
                ? 'Sending Verification Email...'
                : cooldownLeft > 0
                ? `Resend Verification Email (${cooldownLeft}s)`
                : 'Resend Verification Email'}
            </span>
          </button>
        </div>

        <div className="pt-3 border-t border-[var(--border-subtle)] grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void logoutDemoUser()}
            disabled={checking || verifyingOtp || resending || removing}
            className="min-h-[40px] py-2 px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-accent text-xs font-semibold text-[var(--text-main)] inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
          <button
            type="button"
            onClick={() => void handleDeleteUnverified()}
            disabled={checking || verifyingOtp || resending || removing}
            className="min-h-[40px] py-2 px-3 rounded-xl border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/15 text-xs font-semibold text-rose-500 inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{removing ? 'Removing...' : 'Wrong Email? Cancel'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
