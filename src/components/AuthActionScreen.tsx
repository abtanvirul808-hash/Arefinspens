import React, { useEffect, useMemo, useState } from 'react';
import {
  applyActionCode,
  checkActionCode,
  confirmPasswordReset,
  verifyPasswordResetCode,
} from 'firebase/auth';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MailCheck,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { auth, formatLiveSyncError } from '../firebase';
import { useStore } from '../context/StoreContext';
import {
  AUTH_ACTION_LINK_TTL_MS,
  checkAuthActionTokenStatus,
  consumeAuthActionToken,
  formatCountdownMmSs,
} from '../utils/authActionLinks';
import { BrandMartLogo } from './BrandIcons';

type ActionStage =
  | 'checking'
  | 'verify-confirm'
  | 'reset-form'
  | 'success-verify'
  | 'success-reset'
  | 'expired-timeout'
  | 'expired-used'
  | 'invalid';

interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  label: 'Empty' | 'Too short' | 'Weak' | 'Fair' | 'Good' | 'Strong';
  barColorClass: string;
  textColorClass: string;
  checks: {
    minLength: boolean;
    recommendedLength: boolean;
    mixedCase: boolean;
    number: boolean;
    symbol: boolean;
  };
}

function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const checks = {
    minLength: password.length >= 6,
    recommendedLength: password.length >= 8,
    mixedCase: /[a-z]/.test(password) && /[A-Z]/.test(password),
    number: /\d/.test(password),
    symbol: /[^A-Za-z0-9]/.test(password),
  };

  if (!password) {
    return {
      score: 0,
      label: 'Empty',
      barColorClass: 'bg-zinc-700',
      textColorClass: 'text-zinc-400',
      checks,
    };
  }

  if (password.length < 6) {
    return {
      score: 1,
      label: 'Too short',
      barColorClass: 'bg-rose-500',
      textColorClass: 'text-rose-400',
      checks,
    };
  }

  let points = 1;
  if (checks.recommendedLength) points += 1;
  if (checks.mixedCase) points += 1;
  if (checks.number) points += 1;
  if (checks.symbol) points += 1;

  if (points <= 2) {
    return {
      score: 1,
      label: 'Weak',
      barColorClass: 'bg-rose-500',
      textColorClass: 'text-rose-400',
      checks,
    };
  }
  if (points === 3) {
    return {
      score: 2,
      label: 'Fair',
      barColorClass: 'bg-amber-400',
      textColorClass: 'text-amber-300',
      checks,
    };
  }
  if (points === 4) {
    return {
      score: 3,
      label: 'Good',
      barColorClass: 'bg-emerald-400',
      textColorClass: 'text-emerald-300',
      checks,
    };
  }
  return {
    score: 4,
    label: 'Strong',
    barColorClass: 'bg-emerald-500',
    textColorClass: 'text-emerald-400',
    checks,
  };
}

export const AuthActionScreen: React.FC = () => {
  const {
    activeAuthAction,
    dismissAuthAction,
    openForgotPasswordFlow,
    refreshFirebaseEmailVerification,
    setIsAuthModalOpen,
    showToast,
  } = useStore();

  const [stage, setStage] = useState<ActionStage>('checking');
  const [targetEmail, setTargetEmail] = useState<string>('');
  const [expiresAtMs, setExpiresAtMs] = useState<number>(0);
  const [remainingMs, setRemainingMs] = useState<number>(0);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const passwordStrength = useMemo(
    () => evaluatePasswordStrength(newPassword),
    [newPassword]
  );

  const passwordsMatch =
    confirmPassword.length > 0 && newPassword === confirmPassword;
  const passwordsMismatch =
    confirmPassword.length > 0 && newPassword !== confirmPassword;

  useEffect(() => {
    let cancelled = false;

    const validateActionCode = async () => {
      setStage('checking');
      setError(null);

      if (!activeAuthAction?.mode || !activeAuthAction?.oobCode) {
        if (!cancelled) {
          setError(
            activeAuthAction?.rawMode &&
              activeAuthAction.rawMode !== 'resetPassword' &&
              activeAuthAction.rawMode !== 'verifyEmail'
              ? 'This email action link is not supported or has expired.'
              : 'This security link is missing its verification code or has expired.'
          );
          setStage('invalid');
        }
        return;
      }

      const { mode, oobCode, tokenId, expMs } = activeAuthAction;

      // 1. Check URL exp timestamp guard (5-minute limit)
      if (expMs && Date.now() > expMs) {
        if (!cancelled) setStage('expired-timeout');
        return;
      }

      // 2. Check Firestore single-use & server-timestamp 5-minute token guard
      let effectiveExp = expMs || Date.now() + AUTH_ACTION_LINK_TTL_MS;
      if (tokenId) {
        const tokenStatus = await checkAuthActionTokenStatus(tokenId, mode);
        if (!tokenStatus.valid) {
          if (cancelled) return;
          if (tokenStatus.reason === 'used') {
            setStage('expired-used');
          } else if (tokenStatus.reason === 'expired') {
            setStage('expired-timeout');
          } else {
            setStage('invalid');
          }
          return;
        }
        if (tokenStatus.expiresAtMs) {
          effectiveExp = expMs
            ? Math.min(expMs, tokenStatus.expiresAtMs)
            : tokenStatus.expiresAtMs;
        }
      }

      if (Date.now() > effectiveExp) {
        if (!cancelled) setStage('expired-timeout');
        return;
      }

      // 3. Validate Firebase oobCode without auto-applying verification
      if (mode === 'verifyEmail') {
        try {
          const actionInfo = await checkActionCode(auth, oobCode);
          if (cancelled) return;
          const infoEmail =
            typeof actionInfo?.data?.email === 'string'
              ? actionInfo.data.email
              : '';
          setTargetEmail(infoEmail);
          setExpiresAtMs(effectiveExp);
          setRemainingMs(Math.max(0, effectiveExp - Date.now()));
          setStage('verify-confirm');
        } catch (err) {
          if (cancelled) return;
          const msg =
            err instanceof Error
              ? err.message.toLowerCase()
              : String(err || '').toLowerCase();
          if (msg.includes('expired-action-code')) {
            setStage('expired-timeout');
          } else if (msg.includes('invalid-action-code')) {
            setStage('expired-used');
          } else {
            setError(
              formatLiveSyncError(
                err,
                'This email verification link is invalid or has expired.'
              )
            );
            setStage('invalid');
          }
        }
        return;
      }

      // mode === 'resetPassword'
      try {
        const emailFromCode = await verifyPasswordResetCode(auth, oobCode);
        if (cancelled) return;
        setTargetEmail(emailFromCode);
        setExpiresAtMs(effectiveExp);
        setRemainingMs(Math.max(0, effectiveExp - Date.now()));
        setStage('reset-form');
      } catch (err) {
        if (cancelled) return;
        const msg =
          err instanceof Error
            ? err.message.toLowerCase()
            : String(err || '').toLowerCase();
        if (msg.includes('expired-action-code')) {
          setStage('expired-timeout');
        } else if (msg.includes('invalid-action-code')) {
          setStage('expired-used');
        } else {
          setError(
            formatLiveSyncError(
              err,
              'This password reset link is invalid or expired.'
            )
          );
          setStage('invalid');
        }
      }
    };

    void validateActionCode();
    return () => {
      cancelled = true;
    };
  }, [activeAuthAction?.mode, activeAuthAction?.oobCode, activeAuthAction?.tokenId, activeAuthAction?.rawMode, activeAuthAction?.expMs]);

  // Live 5-minute countdown while on Reset Password or Verify Confirmation form
  useEffect(() => {
    if (
      (stage !== 'reset-form' && stage !== 'verify-confirm') ||
      !expiresAtMs
    ) {
      return;
    }
    const tick = () => {
      const left = Math.max(0, expiresAtMs - Date.now());
      setRemainingMs(left);
      if (left <= 0) {
        setStage('expired-timeout');
      }
    };
    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [stage, expiresAtMs]);

  const handleConfirmEmailVerification = async () => {
    if (submitting || !activeAuthAction?.oobCode) return;
    setError(null);

    if (expiresAtMs && Date.now() > expiresAtMs) {
      setStage('expired-timeout');
      return;
    }

    setSubmitting(true);
    try {
      if (activeAuthAction.tokenId) {
        const tokenCheck = await checkAuthActionTokenStatus(
          activeAuthAction.tokenId,
          'verifyEmail'
        );
        if (!tokenCheck.valid) {
          setStage(tokenCheck.reason === 'used' ? 'expired-used' : 'expired-timeout');
          return;
        }
      }

      await applyActionCode(auth, activeAuthAction.oobCode);
      if (activeAuthAction.tokenId) {
        await consumeAuthActionToken(activeAuthAction.tokenId);
      }
      await refreshFirebaseEmailVerification({ silent: true });
      setStage('success-verify');
      showToast('Email verified! This verification link is now expired.');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message.toLowerCase()
          : String(err || '').toLowerCase();
      if (msg.includes('expired-action-code')) {
        setStage('expired-timeout');
      } else if (msg.includes('invalid-action-code')) {
        setStage('expired-used');
      } else {
        setError(
          formatLiveSyncError(
            err,
            'Could not verify your email address right now.'
          )
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || !activeAuthAction?.oobCode) return;
    setError(null);

    if (expiresAtMs && Date.now() > expiresAtMs) {
      setStage('expired-timeout');
      return;
    }
    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match. Please enter the same password twice.');
      return;
    }

    setSubmitting(true);
    try {
      if (activeAuthAction.tokenId) {
        const tokenCheck = await checkAuthActionTokenStatus(
          activeAuthAction.tokenId,
          'resetPassword'
        );
        if (!tokenCheck.valid) {
          setStage(tokenCheck.reason === 'used' ? 'expired-used' : 'expired-timeout');
          return;
        }
      }

      await confirmPasswordReset(auth, activeAuthAction.oobCode, newPassword);
      if (activeAuthAction.tokenId) {
        await consumeAuthActionToken(activeAuthAction.tokenId);
      }
      setNewPassword('');
      setConfirmPassword('');
      setStage('success-reset');
      showToast('Password updated! This reset link has now expired.');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message.toLowerCase()
          : String(err || '').toLowerCase();
      if (msg.includes('expired-action-code')) {
        setStage('expired-timeout');
      } else if (msg.includes('invalid-action-code')) {
        setStage('expired-used');
      } else if (msg.includes('weak-password')) {
        setError('Please choose a stronger password with at least 6 characters.');
      } else {
        setError(
          formatLiveSyncError(err, 'Could not update your password right now.')
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const isReset = activeAuthAction?.mode === 'resetPassword';
  const isVerify = activeAuthAction?.mode === 'verifyEmail';
  const contextLabel = isReset
    ? 'Password Reset'
    : isVerify
    ? 'Email Verification'
    : 'Security Action';

  const isCountdownUrgent = remainingMs > 0 && remainingMs <= 60_000;

  return (
    <div
      className="relative z-10 min-h-[100dvh] w-full flex flex-col items-center justify-center px-4 py-8 sm:py-12 overflow-hidden"
      role="region"
      aria-label="Arefin's Pen Account Security"
    >
      {/* Ambient crimson studio spotlight behind centered card */}
      <div
        className="pointer-events-none fixed inset-0 z-0"
        aria-hidden="true"
        style={{
          background:
            'radial-gradient(680px circle at 50% 38%, rgba(255, 20, 40, 0.14), rgba(101, 0, 8, 0.06) 45%, transparent 72%)',
        }}
      />

      <div className="relative z-10 w-full max-w-md flex flex-col items-center">
        {/* Top Centered Brand Lockup */}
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
            Arefin&apos;s <span className="text-[#ff3547]">Pen</span>
          </p>
          <p className="mt-1 text-xs font-medium tracking-wider uppercase text-zinc-400">
            Account Security &middot; {contextLabel}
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
            {/* STAGE: CHECKING */}
            {stage === 'checking' && (
              <div
                className="py-8 flex flex-col items-center text-center space-y-4"
                aria-live="polite"
              >
                <div className="relative w-14 h-14 flex items-center justify-center">
                  <span
                    className="absolute inset-0 rounded-full border-2 border-[#ff1428]/25 animate-ping"
                    aria-hidden="true"
                  />
                  <span
                    className="absolute inset-0 rounded-full border-2 border-t-[#ff3547] border-r-[#ff1428]/40 border-b-transparent border-l-transparent animate-spin"
                    aria-hidden="true"
                  />
                  {isReset ? (
                    <KeyRound className="w-5 h-5 text-[#ff3547]" />
                  ) : (
                    <Mail className="w-5 h-5 text-[#ff3547]" />
                  )}
                </div>
                <div className="space-y-1.5">
                  <h1 className="font-display text-lg sm:text-xl font-bold text-white">
                    {isReset
                      ? 'Validating Reset Link...'
                      : 'Checking Verification Link...'}
                  </h1>
                  <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
                    Verifying link authenticity and 5-minute single-use security status.
                  </p>
                </div>
              </div>
            )}

            {/* STAGE: VERIFY EMAIL CONFIRMATION (explicit click required before applyActionCode) */}
            {stage === 'verify-confirm' && (
              <div className="space-y-5 text-center">
                <div className="w-13 h-13 mx-auto rounded-2xl border border-[#ff1428]/40 bg-[#ff1428]/10 flex items-center justify-center text-[#ff3547]">
                  <MailCheck className="w-6 h-6" />
                </div>

                <div className="space-y-1.5">
                  <h1 className="font-display text-xl sm:text-2xl font-bold text-white">
                    Confirm Your Email
                  </h1>
                  <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                    Confirm below to activate your Arefin&apos;s Pen account
                    {targetEmail ? (
                      <>
                        {' '}
                        for{' '}
                        <span className="font-semibold text-white break-all">
                          {targetEmail}
                        </span>
                      </>
                    ) : null}
                    .
                  </p>
                </div>

                {expiresAtMs > 0 && (
                  <p
                    className={`inline-flex items-center justify-center gap-1.5 text-xs font-medium ${
                      isCountdownUrgent ? 'text-[#ff3547]' : 'text-zinc-400'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span>5-Minute Security Window &middot; Expires in</span>
                    <span className="font-mono-num font-bold text-white">
                      {formatCountdownMmSs(remainingMs)}
                    </span>
                  </p>
                )}

                {error && (
                  <p
                    role="alert"
                    className="text-left text-xs sm:text-sm font-medium text-rose-300 bg-rose-500/12 border border-rose-500/40 rounded-xl px-3.5 py-2.5"
                  >
                    {error}
                  </p>
                )}

                <div className="space-y-2.5 pt-1">
                  <button
                    type="button"
                    onClick={handleConfirmEmailVerification}
                    disabled={submitting}
                    className="w-full min-h-[48px] py-3 px-4 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-[#ff1428] to-[#c80014] hover:from-[#ff3547] hover:to-[#e00018] shadow-[0_10px_28px_-6px_rgba(255,20,40,0.62)] hover:shadow-[0_14px_34px_-4px_rgba(255,20,40,0.75)] active:scale-[0.985] transition-all disabled:opacity-65 inline-flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff3547] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0e0607]"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Verifying Email...</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-4 h-4" />
                        <span>Confirm &amp; Verify Email</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={dismissAuthAction}
                    className="w-full min-h-[42px] py-2 px-3 rounded-xl border border-zinc-800 bg-[#090405] hover:border-[#ff1428]/50 text-xs font-semibold text-zinc-300 hover:text-white transition-colors inline-flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff3547]"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Return to Website</span>
                  </button>
                </div>
              </div>
            )}

            {/* STAGE: RESET PASSWORD FORM */}
            {stage === 'reset-form' && (
              <div className="space-y-5">
                <div className="flex flex-col items-center text-center space-y-2">
                  <div className="w-12 h-12 rounded-2xl border border-[#ff1428]/40 bg-[#ff1428]/10 flex items-center justify-center text-[#ff3547]">
                    <Lock className="w-5 h-5" />
                  </div>
                  <h1 className="font-display text-xl sm:text-2xl font-bold text-white">
                    Reset Your Password
                  </h1>
                  {targetEmail && (
                    <p className="text-xs sm:text-sm text-zinc-400 break-all">
                      For{' '}
                      <span className="font-semibold text-zinc-100">
                        {targetEmail}
                      </span>
                    </p>
                  )}
                  {expiresAtMs > 0 && (
                    <p
                      className={`inline-flex items-center gap-1.5 text-xs font-medium pt-0.5 ${
                        isCountdownUrgent ? 'text-[#ff3547]' : 'text-zinc-400'
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span>5-Minute Limit &middot; Expires in</span>
                      <span className="font-mono-num font-bold text-zinc-100">
                        {formatCountdownMmSs(remainingMs)}
                      </span>
                    </p>
                  )}
                </div>

                <form
                  onSubmit={handleResetSubmit}
                  className="space-y-4"
                  noValidate
                >
                  {/* New Password */}
                  <div>
                    <label
                      htmlFor="action-new-password"
                      className="block text-xs font-semibold text-zinc-300 mb-1.5"
                    >
                      New Password
                    </label>
                    <div className="relative">
                      <Lock
                        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500"
                        aria-hidden="true"
                      />
                      <input
                        id="action-new-password"
                        type={showNewPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        minLength={6}
                        autoFocus
                        value={newPassword}
                        onChange={(e) => {
                          setNewPassword(e.target.value);
                          if (error) setError(null);
                        }}
                        placeholder="Enter new password (min 6 chars)"
                        className="w-full min-h-[46px] pl-10 pr-12 py-2.5 rounded-xl bg-[#070304] border border-zinc-800 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#ff3547] focus:ring-2 focus:ring-[#ff1428]/25 transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword((prev) => !prev)}
                        aria-label={
                          showNewPassword
                            ? 'Hide new password'
                            : 'Show new password'
                        }
                        aria-pressed={showNewPassword}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff3547]"
                      >
                        {showNewPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>

                    {/* Password Strength Indicator */}
                    <div
                      className="mt-2.5 space-y-1.5"
                      aria-live="polite"
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-zinc-400 font-medium">
                          Password Strength
                        </span>
                        <span
                          className={`font-semibold ${passwordStrength.textColorClass}`}
                        >
                          {passwordStrength.label === 'Empty'
                            ? 'Enter password'
                            : passwordStrength.label}
                        </span>
                      </div>
                      <div
                        className="grid grid-cols-4 gap-1.5"
                        role="progressbar"
                        aria-label="Password strength"
                        aria-valuemin={0}
                        aria-valuemax={4}
                        aria-valuenow={passwordStrength.score}
                      >
                        {[1, 2, 3, 4].map((segment) => {
                          const active = passwordStrength.score >= segment;
                          return (
                            <span
                              key={segment}
                              className={`h-1.5 rounded-full transition-colors duration-200 ${
                                active
                                  ? passwordStrength.barColorClass
                                  : 'bg-zinc-800'
                              }`}
                            />
                          );
                        })}
                      </div>
                      <p className="text-[11px] text-zinc-500 flex flex-wrap items-center gap-x-2 gap-y-0.5 pt-0.5">
                        <span
                          className={
                            passwordStrength.checks.minLength
                              ? 'text-emerald-400'
                              : ''
                          }
                        >
                          6+ chars
                        </span>
                        <span aria-hidden="true">&middot;</span>
                        <span
                          className={
                            passwordStrength.checks.mixedCase
                              ? 'text-emerald-400'
                              : ''
                          }
                        >
                          Upper &amp; lowercase
                        </span>
                        <span aria-hidden="true">&middot;</span>
                        <span
                          className={
                            passwordStrength.checks.number
                              ? 'text-emerald-400'
                              : ''
                          }
                        >
                          Number
                        </span>
                        <span aria-hidden="true">&middot;</span>
                        <span
                          className={
                            passwordStrength.checks.symbol
                              ? 'text-emerald-400'
                              : ''
                          }
                        >
                          Symbol
                        </span>
                      </p>
                    </div>
                  </div>

                  {/* Confirm Password */}
                  <div>
                    <label
                      htmlFor="action-confirm-password"
                      className="block text-xs font-semibold text-zinc-300 mb-1.5"
                    >
                      Confirm Password
                    </label>
                    <div className="relative">
                      <Lock
                        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500"
                        aria-hidden="true"
                      />
                      <input
                        id="action-confirm-password"
                        type={showConfirmPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        minLength={6}
                        value={confirmPassword}
                        onChange={(e) => {
                          setConfirmPassword(e.target.value);
                          if (error) setError(null);
                        }}
                        placeholder="Re-enter your new password"
                        className={`w-full min-h-[46px] pl-10 pr-12 py-2.5 rounded-xl bg-[#070304] border text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 transition-colors ${
                          passwordsMismatch
                            ? 'border-rose-500/70 focus:border-rose-500 focus:ring-rose-500/20'
                            : passwordsMatch
                            ? 'border-emerald-500/60 focus:border-emerald-500 focus:ring-emerald-500/20'
                            : 'border-zinc-800 focus:border-[#ff3547] focus:ring-[#ff1428]/25'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                        aria-label={
                          showConfirmPassword
                            ? 'Hide confirm password'
                            : 'Show confirm password'
                        }
                        aria-pressed={showConfirmPassword}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff3547]"
                      >
                        {showConfirmPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                    {confirmPassword.length > 0 && (
                      <p
                        className={`mt-1.5 text-[11px] font-medium inline-flex items-center gap-1 ${
                          passwordsMatch ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {passwordsMatch ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Passwords match</span>
                          </>
                        ) : (
                          <span>Passwords do not match yet</span>
                        )}
                      </p>
                    )}
                  </div>

                  {error && (
                    <p
                      role="alert"
                      className="text-xs sm:text-sm font-medium text-rose-300 bg-rose-500/12 border border-rose-500/40 rounded-xl px-3.5 py-2.5"
                    >
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full min-h-[48px] py-3 px-4 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-[#ff1428] to-[#c80014] hover:from-[#ff3547] hover:to-[#e00018] shadow-[0_10px_28px_-6px_rgba(255,20,40,0.62)] hover:shadow-[0_14px_34px_-4px_rgba(255,20,40,0.75)] active:scale-[0.985] transition-all disabled:opacity-65 inline-flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff3547] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0e0607]"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Resetting Password...</span>
                      </>
                    ) : (
                      <span>Reset Password</span>
                    )}
                  </button>
                </form>

                <div className="pt-1 text-center">
                  <button
                    type="button"
                    onClick={dismissAuthAction}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-white transition-colors py-1 px-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff3547]"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Return to Website</span>
                  </button>
                </div>
              </div>
            )}

            {/* STAGE: SUCCESS VERIFY EMAIL */}
            {stage === 'success-verify' && (
              <div className="space-y-5 text-center py-1">
                <div className="w-14 h-14 mx-auto rounded-2xl border border-emerald-500/45 bg-emerald-500/12 flex items-center justify-center text-emerald-400 shadow-[0_0_28px_rgba(16,185,129,0.2)]">
                  <CheckCircle2 className="w-7 h-7" />
                </div>
                <div className="space-y-2">
                  <h1 className="font-display text-xl sm:text-2xl font-bold text-white">
                    Email Verified Successfully
                  </h1>
                  <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                    {targetEmail ? (
                      <>
                        Your email{' '}
                        <span className="font-semibold text-white break-all">
                          {targetEmail}
                        </span>{' '}
                        is now confirmed.{' '}
                      </>
                    ) : (
                      'Your email address is now confirmed. '
                    )}
                    This verification link has expired so it cannot be reused.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={dismissAuthAction}
                  className="w-full min-h-[48px] py-3 px-4 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-[#ff1428] to-[#c80014] hover:from-[#ff3547] hover:to-[#e00018] shadow-[0_10px_28px_-6px_rgba(255,20,40,0.62)] hover:shadow-[0_14px_34px_-4px_rgba(255,20,40,0.75)] active:scale-[0.985] transition-all inline-flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff3547]"
                >
                  <span>Return to Website</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* STAGE: SUCCESS PASSWORD RESET */}
            {stage === 'success-reset' && (
              <div className="space-y-5 text-center py-1">
                <div className="w-14 h-14 mx-auto rounded-2xl border border-emerald-500/45 bg-emerald-500/12 flex items-center justify-center text-emerald-400 shadow-[0_0_28px_rgba(16,185,129,0.2)]">
                  <CheckCircle2 className="w-7 h-7" />
                </div>
                <div className="space-y-2">
                  <h1 className="font-display text-xl sm:text-2xl font-bold text-white">
                    Password Updated!
                  </h1>
                  <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                    Your Arefin&apos;s Pen password has been changed and this
                    reset link has expired for your security.
                  </p>
                </div>
                <div className="space-y-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      dismissAuthAction();
                      setIsAuthModalOpen(true);
                    }}
                    className="w-full min-h-[48px] py-3 px-4 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-[#ff1428] to-[#c80014] hover:from-[#ff3547] hover:to-[#e00018] shadow-[0_10px_28px_-6px_rgba(255,20,40,0.62)] hover:shadow-[0_14px_34px_-4px_rgba(255,20,40,0.75)] active:scale-[0.985] transition-all inline-flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff3547]"
                  >
                    <span>Sign In with New Password</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={dismissAuthAction}
                    className="w-full min-h-[42px] py-2 px-3 rounded-xl border border-zinc-800 bg-[#090405] hover:border-[#ff1428]/50 text-xs font-semibold text-zinc-300 hover:text-white transition-colors"
                  >
                    Return to Website
                  </button>
                </div>
              </div>
            )}

            {/* STAGE: EXPIRED / USED / INVALID */}
            {(stage === 'expired-timeout' ||
              stage === 'expired-used' ||
              stage === 'invalid') && (
              <div className="space-y-5 text-center py-1">
                <div className="w-14 h-14 mx-auto rounded-2xl border border-[#ff1428]/45 bg-[#ff1428]/12 flex items-center justify-center text-[#ff3547]">
                  <AlertTriangle className="w-7 h-7" />
                </div>
                <div className="space-y-2">
                  <h1 className="font-display text-xl sm:text-2xl font-bold text-white">
                    {stage === 'expired-used'
                      ? 'Link Already Used'
                      : stage === 'expired-timeout'
                      ? 'Link Expired (5-Minute Limit)'
                      : 'Invalid or Expired Link'}
                  </h1>
                  <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                    {stage === 'expired-used'
                      ? isReset
                        ? 'Your password was already updated with this link, so it automatically expired.'
                        : 'This verification link was already used, so it has automatically expired.'
                      : stage === 'expired-timeout'
                      ? isReset
                        ? 'For your security, password reset links expire after 5 minutes. Request a new link below.'
                        : 'For your security, email verification links expire after 5 minutes. Return to the website to resend a fresh link.'
                      : error ||
                        'This email link is invalid or has already expired. Please request a fresh email link.'}
                  </p>
                </div>

                <div className="space-y-2.5 pt-1">
                  {isReset ? (
                    <button
                      type="button"
                      onClick={openForgotPasswordFlow}
                      className="w-full min-h-[48px] py-3 px-4 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-[#ff1428] to-[#c80014] hover:from-[#ff3547] hover:to-[#e00018] shadow-[0_10px_28px_-6px_rgba(255,20,40,0.62)] hover:shadow-[0_14px_34px_-4px_rgba(255,20,40,0.75)] active:scale-[0.985] transition-all inline-flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff3547]"
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span>Request New Reset Link</span>
                    </button>
                  ) : null}

                  <button
                    type="button"
                    onClick={dismissAuthAction}
                    className={
                      isReset
                        ? 'w-full min-h-[42px] py-2 px-3 rounded-xl border border-zinc-800 bg-[#090405] hover:border-[#ff1428]/50 text-xs font-semibold text-zinc-300 hover:text-white transition-colors inline-flex items-center justify-center gap-1.5'
                        : 'w-full min-h-[48px] py-3 px-4 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-[#ff1428] to-[#c80014] hover:from-[#ff3547] hover:to-[#e00018] shadow-[0_10px_28px_-6px_rgba(255,20,40,0.62)] hover:shadow-[0_14px_34px_-4px_rgba(255,20,40,0.75)] active:scale-[0.985] transition-all inline-flex items-center justify-center gap-2'
                    }
                  >
                    <span>Return to Website</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
