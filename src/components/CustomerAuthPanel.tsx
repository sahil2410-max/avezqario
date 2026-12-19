import { useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  User as UserIcon,
} from 'lucide-react';
import { signInWithCustomToken, type User } from 'firebase/auth';
import { auth, configureAuthPersistence } from '../lib/firebase';
import { apiUrl } from '../lib/apiBase';
import {
  getCustomerPasswordChecks,
  getFriendlyAuthError,
  isValidEmailAddress,
  validateLoginInput,
  validateRegistrationInput,
  type FriendlyAuthError,
} from '../utils/customerAuth';

export type CustomerAuthMode = 'login' | 'signup' | 'otp' | 'forgot';

interface CustomerAuthPanelProps {
  user?: User | null;
  compact?: boolean;
  initialMode?: CustomerAuthMode;
  heading?: string;
  subtitle?: string;
  authError?: FriendlyAuthError | null;
  onEmailSignIn: (params: {
    email: string;
    password: string;
    rememberMe: boolean;
  }) => Promise<void>;
  onEmailRegister: (params: {
    name: string;
    email: string;
    password: string;
    confirmPassword: string;
    rememberMe: boolean;
  }) => Promise<void>;
  onGoogleSignIn: (rememberMe?: boolean) => Promise<void>;
  onGoogleRedirectSignIn: (rememberMe?: boolean) => Promise<void>;
  onForgotPassword: (email: string) => Promise<void>;
  onResendVerification: () => Promise<void>;
  onRefreshVerification: () => Promise<boolean>;
  onSignOut: () => Promise<void>;
  onClearError?: () => void;
}

function GoogleMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export function CustomerAuthPanel({
  user,
  compact = false,
  initialMode = 'login',
  heading,
  subtitle,
  authError,
  onEmailSignIn,
  onEmailRegister,
  onGoogleSignIn,
  onGoogleRedirectSignIn,
  onForgotPassword,
  onResendVerification,
  onRefreshVerification,
  onSignOut,
  onClearError,
}: CustomerAuthPanelProps) {
  const [mode, setMode] = useState<CustomerAuthMode>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string | undefined>>({});
  const [localError, setLocalError] = useState<FriendlyAuthError | null>(null);
  const [infoMessage, setInfoMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [otpChallengeId, setOtpChallengeId] = useState('');
  const [otpMaskedEmail, setOtpMaskedEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');

  const currentHost =
    typeof window !== 'undefined' ? window.location.hostname || 'localhost' : 'localhost';

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const id = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [resendCooldown]);

  const activeError = localError || authError || null;

  const switchMode = (next: CustomerAuthMode) => {
    setMode(next);
    setFieldErrors({});
    setLocalError(null);
    setInfoMessage('');
    setPassword('');
    setConfirmPassword('');
    onClearError?.();
  };

  // VERIFICATION-REQUIRED SCREEN for signed-in unverified email accounts
  if (user && !user.emailVerified) {
    const handleResend = async () => {
      if (resendCooldown > 0 || submitting) return;
      setLocalError(null);
      setInfoMessage('');
      setSubmitting(true);
      try {
        await onResendVerification();
        setResendCooldown(60);
        setInfoMessage(
          `Verification email sent to ${user.email}. Check your inbox and spam folder.`,
        );
      } catch (err) {
        setLocalError(getFriendlyAuthError(err, currentHost));
      } finally {
        setSubmitting(false);
      }
    };

    const handleRefresh = async () => {
      if (submitting) return;
      setLocalError(null);
      setInfoMessage('');
      setSubmitting(true);
      try {
        const verified = await onRefreshVerification();
        if (!verified) {
          setInfoMessage(
            'Your email is not verified yet. Open the verification link in your inbox, then click Refresh Status again.',
          );
        }
      } catch (err) {
        setLocalError(getFriendlyAuthError(err, currentHost));
      } finally {
        setSubmitting(false);
      }
    };

    return (
      <div
        className={
          compact
            ? 'border border-[#DDD7CB] bg-[#EBE6DC] p-5 space-y-4'
            : 'max-w-md mx-auto border border-[#DDD7CB] bg-white p-7 sm:p-8 space-y-5 text-left'
        }
      >
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold tracking-[0.18em] uppercase text-[#777777]">
            Email Verification Required
          </p>
          <h2 className="font-display text-2xl font-semibold text-[#111111]">
            Verify your email address
          </h2>
          <p className="text-sm text-[#555555] leading-relaxed">
            We sent a verification link to{' '}
            <span className="font-medium text-[#111111]">{user.email}</span>. Verify your email
            before accessing orders, saved addresses, or checkout.
          </p>
        </div>

        {activeError && (
          <div
            role="alert"
            className="border border-[#F5C2C2] bg-[#FEF2F2] p-3.5 text-xs text-[#9E2A2B] leading-relaxed"
          >
            {activeError.message}
          </div>
        )}

        {infoMessage && (
          <div
            role="status"
            className="border border-[#B8E2C8] bg-[#F0FDF4] p-3.5 text-xs text-[#166534] leading-relaxed flex items-start gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{infoMessage}</span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            disabled={submitting}
            onClick={handleRefresh}
            className="flex-1 h-11 px-4 bg-[#111111] text-[#F4F1EA] text-xs font-semibold tracking-[0.12em] uppercase hover:bg-[#2a2a2a] transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${submitting ? 'animate-spin' : ''}`} />
            {submitting ? 'Checking...' : "I've Verified — Refresh"}
          </button>
          <button
            type="button"
            disabled={submitting || resendCooldown > 0}
            onClick={handleResend}
            className="h-11 px-4 border border-[#CCC4B6] bg-[#F4F1EA] text-[#111111] text-xs font-semibold tracking-[0.1em] uppercase hover:border-[#111111] transition-colors disabled:opacity-55"
          >
            {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend Email'}
          </button>
        </div>

        <button
          type="button"
          onClick={() => void onSignOut()}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#555555] hover:text-[#111111] underline underline-offset-4"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign out and use a different account
        </button>
      </div>
    );
  }

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setInfoMessage('');
    onClearError?.();

    const errs = validateLoginInput({ email, password });
    setFieldErrors(errs);
    if (errs.email || errs.password) return;

    setSubmitting(true);
    try {
      await onEmailSignIn({ email, password, rememberMe });
      setPassword('');
    } catch (err) {
      setLocalError(getFriendlyAuthError(err, currentHost));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setInfoMessage('');
    onClearError?.();

    const errs = validateRegistrationInput({ name, email, password, confirmPassword });
    setFieldErrors(errs);
    if (errs.name || errs.email || errs.password || errs.confirmPassword) return;

    setSubmitting(true);
    try {
      const res = await fetch(apiUrl('/api/auth/register/send-otp'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          password,
          confirmPassword,
        }),
      });
      const data = (await res.json()) as {
        otpRequired?: boolean;
        challengeId?: string;
        maskedEmail?: string;
        resendCooldownSeconds?: number;
        error?: string;
      };
      if (!res.ok || !data.otpRequired || !data.challengeId) {
        setLocalError({ message: data.error || 'Could not send verification code. Please try again.' });
        return;
      }
      setOtpChallengeId(data.challengeId);
      setOtpMaskedEmail(data.maskedEmail || email.trim());
      setOtpCode('');
      setResendCooldown(data.resendCooldownSeconds ?? 60);
      setMode('otp');
      setInfoMessage('We sent a 6-digit verification code to your email. It expires in 5 minutes.');
    } catch {
      setLocalError({ message: 'Network error while sending verification code. Please try again.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifySignupOtp = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setInfoMessage('');
    onClearError?.();
    const cleaned = otpCode.replace(/\D/g, '').slice(0, 6);
    if (cleaned.length !== 6) {
      setFieldErrors({ otp: 'Enter the 6-digit verification code.' });
      return;
    }
    setFieldErrors({});
    setSubmitting(true);
    try {
      const res = await fetch(apiUrl('/api/auth/register/verify-otp'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          challengeId: otpChallengeId,
          otp: cleaned,
          password,
        }),
      });
      const data = (await res.json()) as {
        verified?: boolean;
        customToken?: string;
        error?: string;
      };
      if (!res.ok || !data.verified || !data.customToken) {
        setLocalError({ message: data.error || 'Verification failed. Please check the code and try again.' });
        return;
      }
      await configureAuthPersistence(rememberMe);
      await signInWithCustomToken(auth, data.customToken);
      setPassword('');
      setConfirmPassword('');
      setOtpCode('');
      setOtpChallengeId('');
    } catch (err) {
      setLocalError(getFriendlyAuthError(err, currentHost));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendSignupOtp = async () => {
    if (resendCooldown > 0 || submitting || !otpChallengeId) return;
    setLocalError(null);
    setInfoMessage('');
    setSubmitting(true);
    try {
      const res = await fetch(apiUrl('/api/auth/register/resend-otp'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ challengeId: otpChallengeId }),
      });
      const data = (await res.json()) as {
        sent?: boolean;
        resendCooldownSeconds?: number;
        cooldownRemainingSec?: number;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        if (typeof data.cooldownRemainingSec === 'number') {
          setResendCooldown(data.cooldownRemainingSec);
        }
        setLocalError({ message: data.error || 'Could not resend verification code.' });
        return;
      }
      setResendCooldown(data.resendCooldownSeconds ?? 60);
      setInfoMessage(data.message || 'A new 6-digit verification code has been sent.');
    } catch {
      setLocalError({ message: 'Network error while resending verification code.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setInfoMessage('');
    onClearError?.();

    if (!isValidEmailAddress(email)) {
      setFieldErrors({ email: 'Enter a valid email address.' });
      return;
    }
    setFieldErrors({});
    setSubmitting(true);
    try {
      await onForgotPassword(email);
      setInfoMessage(
        'If an account exists for that email address, a password reset link has been sent. Please check your inbox and spam folder.',
      );
    } catch (err) {
      setLocalError(getFriendlyAuthError(err, currentHost));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleClick = async () => {
    if (submitting) return;
    setLocalError(null);
    setInfoMessage('');
    onClearError?.();
    setSubmitting(true);
    try {
      await onGoogleSignIn(rememberMe);
    } catch (err) {
      setLocalError(getFriendlyAuthError(err, currentHost));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleRedirectClick = async () => {
    if (submitting) return;
    setLocalError(null);
    setInfoMessage('');
    onClearError?.();
    setSubmitting(true);
    try {
      await onGoogleRedirectSignIn(rememberMe);
    } catch (err) {
      setLocalError(getFriendlyAuthError(err, currentHost));
      setSubmitting(false);
    }
  };

  const pwChecks = getCustomerPasswordChecks(password);

  return (
    <div
      className={
        compact
          ? 'border border-[#DDD7CB] bg-[#EBE6DC]/75 p-5 space-y-5'
          : 'max-w-md mx-auto border border-[#DDD7CB] bg-white p-7 sm:p-8 space-y-6 text-left shadow-[0_10px_30px_rgba(17,17,17,0.04)]'
      }
    >
      <div className={compact ? 'space-y-1' : 'space-y-2 text-center'}>
        <p className="text-[11px] font-semibold tracking-[0.18em] uppercase text-[#777777]">
          AVEZQARIO Account
        </p>
        <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#111111] tracking-tight">
          {heading ||
            (mode === 'login'
              ? 'Sign in to your account'
              : mode === 'signup'
                ? 'Create your account'
                : 'Reset your password')}
        </h2>
        {subtitle && <p className="text-xs sm:text-sm text-[#555555] leading-relaxed">{subtitle}</p>}
        {!subtitle && (
          <p className="text-xs text-[#555555] leading-relaxed">
            {mode === 'login' && 'Access saved addresses, wishlist, order history, and fast checkout.'}
            {mode === 'signup' && 'Register with email or continue with Google for verified order tracking.'}
            {mode === 'forgot' && 'Enter your account email to receive a password reset link.'}
          </p>
        )}
      </div>

      {/* Mode Switch Tabs */}
      {mode !== 'forgot' && mode !== 'otp' && (
        <div role="tablist" aria-label="Account authentication mode" className="grid grid-cols-2 border border-[#DDD7CB] bg-[#F4F1EA]">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            onClick={() => switchMode('login')}
            className={`h-10 text-xs font-semibold tracking-[0.12em] uppercase transition-colors ${
              mode === 'login' ? 'bg-[#111111] text-[#F4F1EA]' : 'text-[#555555] hover:text-[#111111]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signup'}
            onClick={() => switchMode('signup')}
            className={`h-10 text-xs font-semibold tracking-[0.12em] uppercase transition-colors ${
              mode === 'signup' ? 'bg-[#111111] text-[#F4F1EA]' : 'text-[#555555] hover:text-[#111111]'
            }`}
          >
            Create Account
          </button>
        </div>
      )}

      {/* Alerts */}
      {activeError && (
        <div
          role="alert"
          className="border border-[#F5C2C2] bg-[#FEF2F2] p-3.5 text-xs text-[#9E2A2B] space-y-2 leading-relaxed"
        >
          <p className="font-medium">{activeError.message}</p>
          {activeError.suggestRedirect && (
            <button
              type="button"
              onClick={handleGoogleRedirectClick}
              disabled={submitting}
              className="underline font-semibold text-[#111111] hover:text-[#555555]"
            >
              Try Google Sign-In via Redirect instead
            </button>
          )}
          {activeError.suggestPasswordSignIn && mode === 'signup' && (
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="underline font-semibold text-[#111111] hover:text-[#555555] block"
            >
              Switch to Sign In
            </button>
          )}
        </div>
      )}

      {infoMessage && (
        <div
          role="status"
          className="border border-[#B8E2C8] bg-[#F0FDF4] p-3.5 text-xs text-[#166534] leading-relaxed flex items-start gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{infoMessage}</span>
        </div>
      )}

      {/* LOGIN FORM */}
      {mode === 'login' && (
        <form onSubmit={handleLoginSubmit} noValidate className="space-y-4">
          <div>
            <label htmlFor={`${compact ? 'chk-' : 'acc-'}login-email`} className="block text-xs font-medium text-[#222222] mb-1.5">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id={`${compact ? 'chk-' : 'acc-'}login-email`}
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: undefined }));
                }}
                placeholder="you@example.com"
                className="w-full h-11 pl-10 pr-3.5 bg-[#FAF9F6] border border-[#CCC4B6] text-sm focus:border-[#111111] outline-none"
              />
            </div>
            {fieldErrors.email && <p className="text-xs text-[#9E2A2B] mt-1">{fieldErrors.email}</p>}
          </div>

          <div>
            <label htmlFor={`${compact ? 'chk-' : 'acc-'}login-password`} className="block text-xs font-medium text-[#222222] mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id={`${compact ? 'chk-' : 'acc-'}login-password`}
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: undefined }));
                }}
                placeholder="Enter your password"
                className="w-full h-11 pl-10 pr-10 bg-[#FAF9F6] border border-[#CCC4B6] text-sm focus:border-[#111111] outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#666666] hover:text-[#111111] p-1"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {fieldErrors.password && <p className="text-xs text-[#9E2A2B] mt-1">{fieldErrors.password}</p>}
          </div>

          <div className="flex items-center justify-between text-xs pt-0.5">
            <label className="inline-flex items-center gap-2 text-[#444444] cursor-pointer">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="w-4 h-4 accent-[#111111]"
              />
              Keep me signed in
            </label>
            <button
              type="button"
              onClick={() => switchMode('forgot')}
              className="font-medium text-[#111111] underline underline-offset-4 hover:text-[#555555]"
            >
              Forgot password?
            </button>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-11 bg-[#111111] text-[#F4F1EA] text-xs font-semibold tracking-[0.14em] uppercase hover:bg-[#2a2a2a] transition-colors disabled:opacity-60"
          >
            {submitting ? 'Signing In...' : 'Sign In'}
          </button>
        </form>
      )}

      {/* REGISTRATION FORM */}
      {mode === 'signup' && (
        <form onSubmit={handleRegisterSubmit} noValidate className="space-y-4">
          <div>
            <label htmlFor={`${compact ? 'chk-' : 'acc-'}reg-name`} className="block text-xs font-medium text-[#222222] mb-1.5">
              Full Name
            </label>
            <div className="relative">
              <UserIcon className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id={`${compact ? 'chk-' : 'acc-'}reg-name`}
                type="text"
                autoComplete="name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: undefined }));
                }}
                placeholder="Your full name"
                className="w-full h-11 pl-10 pr-3.5 bg-[#FAF9F6] border border-[#CCC4B6] text-sm focus:border-[#111111] outline-none"
              />
            </div>
            {fieldErrors.name && <p className="text-xs text-[#9E2A2B] mt-1">{fieldErrors.name}</p>}
          </div>

          <div>
            <label htmlFor={`${compact ? 'chk-' : 'acc-'}reg-email`} className="block text-xs font-medium text-[#222222] mb-1.5">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id={`${compact ? 'chk-' : 'acc-'}reg-email`}
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: undefined }));
                }}
                placeholder="you@example.com"
                className="w-full h-11 pl-10 pr-3.5 bg-[#FAF9F6] border border-[#CCC4B6] text-sm focus:border-[#111111] outline-none"
              />
            </div>
            {fieldErrors.email && <p className="text-xs text-[#9E2A2B] mt-1">{fieldErrors.email}</p>}
          </div>

          <div>
            <label htmlFor={`${compact ? 'chk-' : 'acc-'}reg-password`} className="block text-xs font-medium text-[#222222] mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id={`${compact ? 'chk-' : 'acc-'}reg-password`}
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: undefined }));
                }}
                placeholder="Create a strong password"
                className="w-full h-11 pl-10 pr-10 bg-[#FAF9F6] border border-[#CCC4B6] text-sm focus:border-[#111111] outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#666666] hover:text-[#111111] p-1"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {fieldErrors.password && <p className="text-xs text-[#9E2A2B] mt-1">{fieldErrors.password}</p>}
            <ul className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11px] text-[#666666] bg-[#FAF9F6] border border-[#EAE5DA] p-2.5">
              {pwChecks.map((rule) => (
                <li key={rule.id} className={rule.met ? 'text-[#166534] font-medium' : ''}>
                  {rule.met ? '✓ ' : '• '}
                  {rule.label}
                </li>
              ))}
            </ul>
          </div>

          <div>
            <label htmlFor={`${compact ? 'chk-' : 'acc-'}reg-confirm`} className="block text-xs font-medium text-[#222222] mb-1.5">
              Confirm Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id={`${compact ? 'chk-' : 'acc-'}reg-confirm`}
                type={showConfirmPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (fieldErrors.confirmPassword) {
                    setFieldErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                  }
                }}
                placeholder="Re-enter your password"
                className="w-full h-11 pl-10 pr-10 bg-[#FAF9F6] border border-[#CCC4B6] text-sm focus:border-[#111111] outline-none"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#666666] hover:text-[#111111] p-1"
              >
                {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {fieldErrors.confirmPassword && (
              <p className="text-xs text-[#9E2A2B] mt-1">{fieldErrors.confirmPassword}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-11 bg-[#111111] text-[#F4F1EA] text-xs font-semibold tracking-[0.14em] uppercase hover:bg-[#2a2a2a] transition-colors disabled:opacity-60"
          >
            {submitting ? 'Creating Account...' : 'Create Account'}
          </button>
        </form>
      )}

      {/* SIGNUP 6-DIGIT EMAIL OTP VERIFICATION */}
      {mode === 'otp' && (
        <form onSubmit={handleVerifySignupOtp} noValidate className="space-y-4">
          <p className="text-xs text-[#555555] leading-relaxed">
            Enter the 6-digit verification code sent to{' '}
            <span className="font-semibold text-[#111111]">{otpMaskedEmail || email}</span>.
          </p>
          <div>
            <label htmlFor={`${compact ? 'chk-' : 'acc-'}signup-otp`} className="block text-xs font-medium text-[#222222] mb-1.5">
              6-Digit Verification Code
            </label>
            <input
              id={`${compact ? 'chk-' : 'acc-'}signup-otp`}
              type="text"
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              autoComplete="one-time-code"
              value={otpCode}
              onChange={(e) => {
                setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                if (fieldErrors.otp) setFieldErrors((prev) => ({ ...prev, otp: undefined }));
              }}
              placeholder="000000"
              className="w-full h-12 px-4 bg-[#FAF9F6] border border-[#CCC4B6] text-center font-mono text-2xl tracking-[0.35em] focus:border-[#111111] outline-none"
            />
            {fieldErrors.otp && <p className="text-xs text-[#9E2A2B] mt-1">{fieldErrors.otp}</p>}
          </div>

          <button
            type="submit"
            disabled={submitting || otpCode.length !== 6}
            className="w-full h-11 bg-[#111111] text-[#F4F1EA] text-xs font-semibold tracking-[0.14em] uppercase hover:bg-[#2a2a2a] transition-colors disabled:opacity-60"
          >
            {submitting ? 'Verifying...' : 'Verify & Create Account'}
          </button>

          <div className="flex items-center justify-between pt-1 text-xs">
            <button
              type="button"
              onClick={handleResendSignupOtp}
              disabled={resendCooldown > 0 || submitting}
              className="inline-flex items-center gap-1.5 font-medium text-[#111111] disabled:text-[#888888]"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend Code'}
            </button>
            <button
              type="button"
              onClick={() => switchMode('signup')}
              className="text-[#555555] hover:text-[#111111] underline underline-offset-4"
            >
              Edit Registration
            </button>
          </div>
        </form>
      )}

      {/* FORGOT PASSWORD FORM */}
      {mode === 'forgot' && (
        <form onSubmit={handleForgotSubmit} noValidate className="space-y-4">
          <div>
            <label htmlFor={`${compact ? 'chk-' : 'acc-'}forgot-email`} className="block text-xs font-medium text-[#222222] mb-1.5">
              Account Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id={`${compact ? 'chk-' : 'acc-'}forgot-email`}
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: undefined }));
                }}
                placeholder="you@example.com"
                className="w-full h-11 pl-10 pr-3.5 bg-[#FAF9F6] border border-[#CCC4B6] text-sm focus:border-[#111111] outline-none"
              />
            </div>
            {fieldErrors.email && <p className="text-xs text-[#9E2A2B] mt-1">{fieldErrors.email}</p>}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-11 bg-[#111111] text-[#F4F1EA] text-xs font-semibold tracking-[0.14em] uppercase hover:bg-[#2a2a2a] transition-colors disabled:opacity-60"
          >
            {submitting ? 'Sending Reset Link...' : 'Send Reset Link'}
          </button>

          <div className="text-center">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="text-xs text-[#555555] hover:text-[#111111] underline underline-offset-4"
            >
              Back to Sign In
            </button>
          </div>
        </form>
      )}

      {/* GOOGLE OAUTH DIVIDER & BUTTON */}
      {mode !== 'forgot' && mode !== 'otp' && (
        <>
          <div className="relative flex items-center gap-3">
            <span className="h-px bg-[#DDD7CB] flex-1" />
            <span className="text-[11px] uppercase tracking-[0.14em] text-[#777777]">or</span>
            <span className="h-px bg-[#DDD7CB] flex-1" />
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={handleGoogleClick}
            className="w-full h-11 px-4 border border-[#CCC4B6] bg-[#FAF9F6] text-[#111111] text-xs font-semibold tracking-[0.12em] uppercase hover:border-[#111111] hover:bg-[#F4F1EA] transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2.5"
          >
            <GoogleMark />
            <span>CONTINUE WITH GOOGLE</span>
          </button>
        </>
      )}
    </div>
  );
}
