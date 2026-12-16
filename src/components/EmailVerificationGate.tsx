import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Loader2,
  LogOut,
  Mail,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatCountdownMmSs } from '../utils/authActionLinks';
import { BrandMartLogo } from './BrandIcons';

export const EmailVerificationGate: React.FC = () => {
  const {
    pendingVerificationEmail,
    emailOtpExpiresAtMs,
    emailOtpResendAvailableAtMs,
    emailOtpAttemptsRemaining,
    emailOtpInvalidated,
    emailOtpStatusLoaded,
    emailOtpLastError,
    sendEmailVerificationOtp,
    verifyEmailVerificationOtp,
    refreshEmailOtpStatus,
    completeEmailVerificationSuccess,
    cancelUnverifiedRegistration,
  } = useStore();

  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [verifiedDone, setVerifiedDone] = useState(false);
  const [error, setError] = useState<string | null>(emailOtpLastError);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const autoRequestedRef = useRef<boolean>(false);

  const expiresRemainingMs = useMemo(
    () => (emailOtpExpiresAtMs > 0 ? Math.max(0, emailOtpExpiresAtMs - nowMs) : 0),
    [emailOtpExpiresAtMs, nowMs]
  );

  const cooldownRemainingSec = useMemo(
    () =>
      emailOtpResendAvailableAtMs > nowMs
        ? Math.max(1, Math.ceil((emailOtpResendAvailableAtMs - nowMs) / 1000))
        : 0,
    [emailOtpResendAvailableAtMs, nowMs]
  );

  const isOtpExpired = emailOtpExpiresAtMs > 0 && expiresRemainingMs <= 0;
  const isOtpLockedOut = emailOtpInvalidated || emailOtpAttemptsRemaining <= 0;
  const isUrgentExpiry = expiresRemainingMs > 0 && expiresRemainingMs <= 60_000;
  const codeValue = digits.join('');
  const isCodeComplete = /^\d{6}$/.test(codeValue);

  // Sync server-reported send errors (for example during initial registration dispatch)
  useEffect(() => {
    if (emailOtpLastError) {
      setError(emailOtpLastError);
    }
  }, [emailOtpLastError]);

  // Refresh OTP challenge status from server on mount
  useEffect(() => {
    void refreshEmailOtpStatus();
  }, []);

  // Auto-send OTP once when an unverified user lands here with no active OTP and no cooldown
  useEffect(() => {
    if (!emailOtpStatusLoaded || autoRequestedRef.current || verifiedDone) return;
    if (emailOtpLastError) {
      autoRequestedRef.current = true;
      return;
    }
    const now = Date.now();
    const hasActiveChallenge =
      emailOtpExpiresAtMs > now &&
      !emailOtpInvalidated &&
      emailOtpAttemptsRemaining > 0;
    const cooldownActive = emailOtpResendAvailableAtMs > now;

    if (!hasActiveChallenge && !cooldownActive && !emailOtpInvalidated) {
      autoRequestedRef.current = true;
      setResending(true);
      void sendEmailVerificationOtp().then((res) => {
        setResending(false);
        if (res.ok && res.emailSent) {
          setStatusMessage(
            `A 6-digit verification code has been sent to ${pendingVerificationEmail}.`
          );
          setError(null);
        } else if (!res.ok && res.error) {
          setError(res.error);
        }
      });
    } else {
      autoRequestedRef.current = true;
      if (hasActiveChallenge) {
        setStatusMessage(
          `Enter the 6-digit verification code sent to ${pendingVerificationEmail}.`
        );
      }
    }
  }, [
    emailOtpStatusLoaded,
    emailOtpExpiresAtMs,
    emailOtpResendAvailableAtMs,
    emailOtpAttemptsRemaining,
    emailOtpInvalidated,
    emailOtpLastError,
    pendingVerificationEmail,
    verifiedDone,
  ]);

  // Automatically remove unverified account/email/username if all 5 OTP attempts fail
  useEffect(() => {
    if (!emailOtpStatusLoaded || !isOtpLockedOut || verifiedDone || cancelling) return;
    const timer = window.setTimeout(() => {
      setCancelling(true);
      void cancelUnverifiedRegistration({
        reopenRegister: true,
        message:
          'Verification failed after maximum attempts — your unverified account, email, and username were deleted.',
      }).finally(() => {
        setCancelling(false);
      });
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [emailOtpStatusLoaded, isOtpLockedOut, verifiedDone, cancelling]);

  // 1-second live countdown ticker for 5-min expiration & 60s resend cooldown
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 500);
    return () => window.clearInterval(timer);
  }, []);

  // Focus first OTP box on mount
  useEffect(() => {
    const t = window.setTimeout(() => {
      inputRefs.current[0]?.focus();
    }, 120);
    return () => window.clearTimeout(t);
  }, []);

  const focusBox = (index: number) => {
    const clamped = Math.max(0, Math.min(5, index));
    inputRefs.current[clamped]?.focus();
    inputRefs.current[clamped]?.select();
  };

  const applyCodeDigits = (startIndex: number, raw: string) => {
    const numeric = raw.replace(/\D/g, '');
    if (!numeric) return;

    setDigits((prev) => {
      const next = [...prev];
      let cursor = startIndex;
      for (const ch of numeric) {
        if (cursor > 5) break;
        next[cursor] = ch;
        cursor += 1;
      }
      const nextFocus = Math.min(5, cursor);
      window.requestAnimationFrame(() => {
        inputRefs.current[nextFocus]?.focus();
      });
      return next;
    });
    if (error) setError(null);
  };

  const handleBoxChange = (index: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    if (!val) {
      setDigits((prev) => {
        const next = [...prev];
        next[index] = '';
        return next;
      });
      return;
    }
    applyCodeDigits(index, val);
  };

  const handleBoxKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      e.preventDefault();
      if (digits[index]) {
        setDigits((prev) => {
          const next = [...prev];
          next[index] = '';
          return next;
        });
      } else if (index > 0) {
        setDigits((prev) => {
          const next = [...prev];
          next[index - 1] = '';
          return next;
        });
        focusBox(index - 1);
      }
      if (error) setError(null);
      return;
    }
    if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      focusBox(index - 1);
      return;
    }
    if (e.key === 'ArrowRight' && index < 5) {
      e.preventDefault();
      focusBox(index + 1);
      return;
    }
    if (e.key === 'Enter' && isCodeComplete && !submitting && !isOtpExpired && !isOtpLockedOut) {
      e.preventDefault();
      void handleVerifySubmit();
    }
  };

  const handleBoxPaste = (index: number, e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text');
    const numeric = pasted.replace(/\D/g, '');
    if (!numeric) return;
    e.preventDefault();
    const targetStart = numeric.length >= 6 ? 0 : index;
    applyCodeDigits(targetStart, numeric);
  };

  const handleVerifySubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (submitting || verifiedDone) return;
    setError(null);

    if (!isCodeComplete) {
      setError('Please enter all 6 digits of your verification code.');
      const firstEmpty = digits.findIndex((d) => !d);
      focusBox(firstEmpty === -1 ? 0 : firstEmpty);
      return;
    }

    if (isOtpExpired) {
      setError('This verification code has expired after 5 minutes. Please click Resend Code.');
      return;
    }

    if (isOtpLockedOut) {
      setError('Too many failed attempts. Please request a new 6-digit verification code.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await verifyEmailVerificationOtp(codeValue);
      if (!res.ok) {
        setError(res.error || 'Could not verify code. Please check the digits and try again.');
        if (res.code === 'OTP_INVALID') {
          setDigits(['', '', '', '', '', '']);
          window.requestAnimationFrame(() => focusBox(0));
        }
        return;
      }
      setVerifiedDone(true);
      setStatusMessage('Email verified! Redirecting to Arefin Mart...');
      setError(null);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    if (resending || cooldownRemainingSec > 0 || submitting) return;
    setError(null);
    setResending(true);
    try {
      const res = await sendEmailVerificationOtp();
      if (!res.ok) {
        setError(res.error || 'Could not resend verification code right now.');
        return;
      }
      setDigits(['', '', '', '', '', '']);
      setStatusMessage(
        `A fresh 6-digit verification code has been sent to ${pendingVerificationEmail}.`
      );
      window.requestAnimationFrame(() => focusBox(0));
    } finally {
      setResending(false);
    }
  };

  const handleCancelUnverified = async () => {
    if (cancelling || verifiedDone) return;
    setCancelling(true);
    try {
      await cancelUnverifiedRegistration({
        reopenRegister: true,
        message:
          'Verification cancelled — your email, username, and unverified account were deleted.',
      });
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div
      className="relative z-10 min-h-[100dvh] w-full flex flex-col items-center justify-center px-4 py-8 sm:py-12 overflow-hidden"
      role="region"
      aria-label="Arefin Mart Email Verification"
    >
      {/* Subtle studio crimson spotlight */}
      <div
        className="pointer-events-none fixed inset-0 z-0"
        aria-hidden="true"
        style={{
          background:
            'radial-gradient(680px circle at 50% 38%, rgba(255, 20, 40, 0.14), rgba(101, 0, 8, 0.06) 45%, transparent 72%)',
        }}
      />

      <div className="relative z-10 w-full max-w-md flex flex-col items-center">
        {/* Top Centered Arefin Mart Brand Lockup */}
        <div className="flex flex-col items-center text-center mb-5 sm:mb-6">
          <div className="relative mb-3">
            <div
              className="pointer-events-none absolute -inset-3 rounded-2xl blur-xl opacity-55"
              style={{
                background:
                  'radial-gradient(circle, rgba(255, 20, 40, 0.55) 0%, transparent 70%)',
              }}
              aria-hidden="true"
            />
            <BrandMartLogo
              iconClassName="relative w-12 h-11 sm:w-14 sm:h-12 border-[#ff3547]/65 shadow-[0_0_28px_rgba(255,20,40,0.45)]"
            />
          </div>
          <p className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
            Arefin <span className="text-[#ff3547]">Mart</span>
          </p>
          <p className="mt-1 text-xs font-medium tracking-wider text-zinc-400">
            Account Security &middot; Email Verification
          </p>
        </div>

        {/* Centered Obsidian & Crimson Card */}
        <div className="relative w-full rounded-2xl sm:rounded-3xl border border-[#ff1428]/35 bg-[#0e0607]/95 backdrop-blur-2xl shadow-[0_28px_90px_-24px_rgba(255,20,40,0.42)] overflow-hidden">
          <div
            className="h-px w-full"
            style={{
              background:
                'linear-gradient(90deg, transparent 0%, rgba(255, 53, 71, 0.78) 50%, transparent 100%)',
            }}
            aria-hidden="true"
          />

          <div className="p-6 sm:p-8">
            {verifiedDone ? (
              <div className="space-y-5 text-center py-2">
                <div className="w-14 h-14 mx-auto rounded-2xl border border-emerald-500/45 bg-emerald-500/12 flex items-center justify-center text-emerald-400 shadow-[0_0_28px_rgba(16,185,129,0.2)]">
                  <CheckCircle2 className="w-7 h-7" />
                </div>
                <div className="space-y-2">
                  <h1 className="font-display text-xl sm:text-2xl font-bold text-white">
                    Email Verified
                  </h1>
                  <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                    <span className="font-semibold text-white break-all">
                      {pendingVerificationEmail}
                    </span>{' '}
                    is now confirmed. Your Arefin Mart account is active.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={completeEmailVerificationSuccess}
                  className="cta-glow-red w-full min-h-[48px] py-3 px-4 rounded-xl text-sm font-semibold active:scale-[0.985] transition-all inline-flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff3547]"
                >
                  <span>Continue to Arefin Mart</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <form onSubmit={handleVerifySubmit} className="space-y-6" noValidate>
                <div className="flex flex-col items-center text-center space-y-2">
                  <div className="w-12 h-12 rounded-2xl border border-[#ff1428]/40 bg-[#ff1428]/10 flex items-center justify-center text-[#ff3547]">
                    <Mail className="w-5 h-5" />
                  </div>
                  <h1 className="font-display text-xl sm:text-2xl font-bold text-white text-balance">
                    Verify Your Email
                  </h1>
                  <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                    Enter the 6-digit verification code sent to{' '}
                    <span className="font-semibold text-white break-all">
                      {pendingVerificationEmail}
                    </span>
                  </p>
                </div>

                {/* Six-Digit OTP Input Boxes */}
                <div className="space-y-3">
                  <div
                    className="grid grid-cols-6 gap-2 sm:gap-2.5"
                    role="group"
                    aria-label="6-digit verification code"
                  >
                    {digits.map((digit, index) => (
                      <input
                        key={index}
                        ref={(el) => {
                          inputRefs.current[index] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        autoComplete={index === 0 ? 'one-time-code' : 'off'}
                        aria-label={`Verification digit ${index + 1}`}
                        maxLength={6}
                        value={digit}
                        disabled={submitting}
                        onChange={(e) => handleBoxChange(index, e)}
                        onKeyDown={(e) => handleBoxKeyDown(index, e)}
                        onPaste={(e) => handleBoxPaste(index, e)}
                        className={`w-full aspect-[5/6] min-h-[48px] sm:min-h-[54px] text-center font-mono-num text-xl sm:text-2xl font-extrabold rounded-xl bg-[#070304] border transition-all focus:outline-none focus:ring-2 ${
                          error
                            ? 'border-rose-500/75 text-white focus:border-rose-500 focus:ring-rose-500/25'
                            : digit
                            ? 'border-[#ff3547] text-white shadow-[0_0_14px_rgba(255,20,40,0.2)] focus:border-[#ff3547] focus:ring-[#ff1428]/30'
                            : 'border-zinc-800 text-white focus:border-[#ff3547] focus:ring-[#ff1428]/30'
                        }`}
                      />
                    ))}
                  </div>

                  {/* Expiration & Attempts Row (Clean unboxed typography) */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-0.5">
                    {emailOtpExpiresAtMs > 0 ? (
                      <span
                        className={`inline-flex items-center gap-1.5 font-medium ${
                          isOtpExpired
                            ? 'text-rose-400'
                            : isUrgentExpiry
                            ? 'text-[#ff3547]'
                            : 'text-zinc-400'
                        }`}
                      >
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                        {isOtpExpired ? (
                          <span>Code expired (5-minute limit)</span>
                        ) : (
                          <span>
                            Expires in{' '}
                            <strong className="font-mono-num text-white">
                              {formatCountdownMmSs(expiresRemainingMs)}
                            </strong>
                          </span>
                        )}
                      </span>
                    ) : (
                      <span className="text-zinc-400">5-minute code window</span>
                    )}

                    <span className="text-zinc-400 font-mono-num">
                      {emailOtpAttemptsRemaining}/5 tries left
                    </span>
                  </div>
                </div>

                {/* Status / Error Alerts */}
                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 text-xs sm:text-sm font-medium text-rose-300 bg-rose-500/12 border border-rose-500/40 rounded-xl px-3.5 py-2.5"
                  >
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{error}</span>
                  </div>
                )}

                {!error && statusMessage && (
                  <p
                    role="status"
                    className="text-xs font-medium text-zinc-300 bg-white/[0.04] border border-white/10 rounded-xl px-3.5 py-2.5 leading-relaxed text-center"
                  >
                    {statusMessage}
                  </p>
                )}

                {/* Primary Verify Button */}
                <div className="space-y-2.5">
                  <button
                    type="submit"
                    disabled={submitting || !isCodeComplete || isOtpExpired || isOtpLockedOut}
                    className="cta-glow-red w-full min-h-[48px] py-3 px-4 rounded-xl text-sm font-semibold active:scale-[0.985] transition-all disabled:opacity-55 inline-flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff3547] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0e0607]"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Verifying Code...</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-4 h-4" />
                        <span>Verify Email Address</span>
                      </>
                    )}
                  </button>

                  {/* Resend OTP with 60-second Cooldown */}
                  <button
                    type="button"
                    onClick={handleResendOtp}
                    disabled={resending || cooldownRemainingSec > 0 || submitting}
                    className="w-full min-h-[44px] py-2.5 px-4 rounded-xl border border-zinc-800 bg-[#090405] hover:border-[#ff1428]/55 text-xs sm:text-sm font-semibold text-zinc-200 hover:text-white transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff3547]"
                  >
                    {resending ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-[#ff3547]" />
                        <span>Sending New Code...</span>
                      </>
                    ) : cooldownRemainingSec > 0 ? (
                      <>
                        <Clock className="w-4 h-4 text-zinc-400" />
                        <span className="font-mono-num">
                          Resend Code ({cooldownRemainingSec}s)
                        </span>
                      </>
                    ) : (
                      <>
                        <RefreshCw className="w-4 h-4 text-[#ff3547]" />
                        <span>Resend Verification Code</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Cancel / Delete Unverified Account & Clear Typed Info */}
                <div className="pt-2 border-t border-white/10 text-center space-y-1.5">
                  <button
                    type="button"
                    disabled={cancelling || submitting}
                    onClick={() => void handleCancelUnverified()}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-rose-300 transition-colors py-1.5 px-3 rounded-lg disabled:opacity-55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff3547]"
                  >
                    {cancelling ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Deleting unverified signup...</span>
                      </>
                    ) : (
                      <>
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Cancel &amp; delete unverified email &amp; username</span>
                      </>
                    )}
                  </button>
                  <p className="text-[11px] text-zinc-500">
                    Your account is only created after verifying this 6-digit code.
                  </p>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
