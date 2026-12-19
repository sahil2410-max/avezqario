import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { adminFetch } from '../../lib/firebase';

export type AdminAuthMode =
  | 'login'
  | 'setup'
  | 'otp'
  | 'forgot-email'
  | 'forgot-otp'
  | 'forgot-new-password';

interface AdminAuthViewProps {
  setupRequired: boolean;
  setupTokenConfigured: boolean;
  otpSecretConfigured: boolean;
  emailConfigured: boolean;
  onAuthenticated: (email: string, expiresAt: number | null) => void;
  onRefreshSession: () => Promise<void>;
  onExitToStore: () => void;
}

function getPasswordChecks(pw: string) {
  return [
    { label: 'At least 10 characters', met: pw.length >= 10 },
    { label: 'One uppercase letter (A-Z)', met: /[A-Z]/.test(pw) },
    { label: 'One lowercase letter (a-z)', met: /[a-z]/.test(pw) },
    { label: 'One number (0-9)', met: /[0-9]/.test(pw) },
    { label: 'One special character (!@#$...)', met: /[^A-Za-z0-9]/.test(pw) },
  ];
}

export function AdminAuthView({
  setupRequired,
  setupTokenConfigured,
  otpSecretConfigured,
  emailConfigured,
  onAuthenticated,
  onRefreshSession,
  onExitToStore,
}: AdminAuthViewProps) {
  const [mode, setMode] = useState<AdminAuthMode>(setupRequired ? 'setup' : 'login');

  useEffect(() => {
    setMode((prev) => {
      if (setupRequired && prev === 'login') return 'setup';
      if (!setupRequired && prev === 'setup') return 'login';
      return prev;
    });
  }, [setupRequired]);

  // Shared credentials & verification state
  const [setupToken, setSetupToken] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [challengeId, setChallengeId] = useState('');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const id = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [resendCooldown]);

  const clearAlerts = () => {
    setErrorMsg('');
    setInfoMsg('');
  };

  const handleSetupSubmit = async (e: FormEvent) => {
    e.preventDefault();
    clearAlerts();
    setSubmitting(true);
    try {
      const res = await adminFetch('/api/admin/auth/setup', {
        method: 'POST',
        body: JSON.stringify({
          setupToken: setupToken.trim(),
          email: email.trim(),
          password,
          confirmPassword,
        }),
      });
      const data = (await res.json()) as { configured?: boolean; message?: string; error?: string };
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not configure administrator password.');
        return;
      }
      setSetupToken('');
      setPassword('');
      setConfirmPassword('');
      await onRefreshSession();
      setMode('login');
      setInfoMsg(data.message || 'Administrator password saved. Sign in to receive your login OTP.');
    } catch {
      setErrorMsg('Network error while saving administrator credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    clearAlerts();
    setSubmitting(true);
    try {
      const res = await adminFetch('/api/admin/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: email.trim(),
          password,
          rememberMe,
        }),
      });
      const data = (await res.json()) as {
        authenticated?: boolean;
        email?: string;
        expiresAt?: number | null;
        otpRequired?: boolean;
        challengeId?: string;
        maskedEmail?: string;
        resendCooldownSeconds?: number;
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(data.error || 'Access denied.');
        return;
      }
      if (data.authenticated && data.email) {
        setPassword('');
        onAuthenticated(data.email, data.expiresAt ?? null);
        return;
      }
      if (data.otpRequired && data.challengeId) {
        setChallengeId(data.challengeId);
        setMaskedEmail(data.maskedEmail || email.trim());
        setOtp('');
        setPassword('');
        setResendCooldown(data.resendCooldownSeconds ?? 60);
        setMode('otp');
        setInfoMsg('A 6-digit verification code has been sent to your authorized admin email.');
      }
    } catch {
      setErrorMsg('Unable to reach authentication server.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: FormEvent) => {
    e.preventDefault();
    clearAlerts();
    setSubmitting(true);
    try {
      const res = await adminFetch('/api/admin/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({
          challengeId,
          otp: otp.trim(),
        }),
      });
      const data = (await res.json()) as {
        authenticated?: boolean;
        email?: string;
        expiresAt?: number | null;
        error?: string;
      };
      if (!res.ok || !data.authenticated || !data.email) {
        setErrorMsg(data.error || 'Invalid verification code.');
        return;
      }
      setOtp('');
      setChallengeId('');
      onAuthenticated(data.email, data.expiresAt ?? null);
    } catch {
      setErrorMsg('Failed to verify OTP with server.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0 || !challengeId) return;
    clearAlerts();
    setSubmitting(true);
    try {
      const res = await adminFetch('/api/admin/auth/resend-otp', {
        method: 'POST',
        body: JSON.stringify({ challengeId }),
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
        setErrorMsg(data.error || 'Could not resend verification code.');
        return;
      }
      setResendCooldown(data.resendCooldownSeconds ?? 60);
      setInfoMsg(data.message || 'A new 6-digit verification code has been emailed.');
    } catch {
      setErrorMsg('Failed to contact server while resending verification code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    clearAlerts();
    setSubmitting(true);
    try {
      const res = await adminFetch('/api/admin/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = (await res.json()) as {
        otpRequired?: boolean;
        challengeId?: string;
        resendCooldownSeconds?: number;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not start password reset.');
        return;
      }
      setChallengeId(data.challengeId || '');
      setOtp('');
      setResendCooldown(data.resendCooldownSeconds ?? 60);
      setMode('forgot-otp');
      setInfoMsg(
        data.message ||
          'If this email is an authorized administrator account, a reset verification code has been sent.',
      );
    } catch {
      setErrorMsg('Network error while starting password reset.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyResetOtp = async (e: FormEvent) => {
    e.preventDefault();
    clearAlerts();
    setSubmitting(true);
    try {
      const res = await adminFetch('/api/admin/auth/verify-reset-otp', {
        method: 'POST',
        body: JSON.stringify({ challengeId, otp: otp.trim() }),
      });
      const data = (await res.json()) as { verified?: boolean; resetToken?: string; error?: string };
      if (!res.ok || !data.verified || !data.resetToken) {
        setErrorMsg(data.error || 'Verification failed.');
        return;
      }
      setResetToken(data.resetToken);
      setOtp('');
      setPassword('');
      setConfirmPassword('');
      setMode('forgot-new-password');
      setInfoMsg('Email verified. Choose a strong new administrator password.');
    } catch {
      setErrorMsg('Unable to verify reset code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompleteReset = async (e: FormEvent) => {
    e.preventDefault();
    clearAlerts();
    setSubmitting(true);
    try {
      const res = await adminFetch('/api/admin/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          resetToken,
          newPassword: password,
          confirmPassword,
        }),
      });
      const data = (await res.json()) as { reset?: boolean; message?: string; error?: string };
      if (!res.ok || !data.reset) {
        setErrorMsg(data.error || 'Failed to update password.');
        return;
      }
      setResetToken('');
      setChallengeId('');
      setPassword('');
      setConfirmPassword('');
      await onRefreshSession();
      setMode('login');
      setInfoMsg(
        data.message || 'Password updated successfully. Sign in with your new credentials.',
      );
    } catch {
      setErrorMsg('Failed to update administrator password.');
    } finally {
      setSubmitting(false);
    }
  };

  const passwordChecks = getPasswordChecks(password);

  return (
    <section className="min-h-screen bg-[#F4F1EA] text-[#111111] flex flex-col justify-between px-4 py-8 sm:px-6">
      {/* Top Studio Bar */}
      <div className="max-w-md w-full mx-auto flex items-center justify-between">
        <button
          type="button"
          onClick={onExitToStore}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#555555] hover:text-[#111111] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Storefront
        </button>
        <span className="text-[11px] tracking-[0.2em] uppercase text-[#777777] font-semibold">
          AVEZQARIO
        </span>
      </div>

      {/* Main Security Card */}
      <div className="max-w-md w-full mx-auto my-8 bg-white border border-[#DDD7CB] shadow-[0_12px_40px_rgba(17,17,17,0.06)]">
        {/* Obsidian Header */}
        <div className="bg-[#111111] text-[#F4F1EA] px-7 py-6 border-b border-[#262626]">
          <div className="flex items-center gap-2.5 text-[#B5A58D] mb-2">
            <ShieldCheck className="w-4 h-4" />
            <span className="text-[10px] tracking-[0.24em] uppercase font-semibold">
              Protected Admin Studio
            </span>
          </div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-white">
            {mode === 'setup' && 'Configure Admin Password'}
            {mode === 'login' && 'Administrator Sign In'}
            {mode === 'otp' && 'Verify Login Code'}
            {mode === 'forgot-email' && 'Reset Admin Password'}
            {mode === 'forgot-otp' && 'Verify Reset Code'}
            {mode === 'forgot-new-password' && 'Set New Password'}
          </h1>
          <p className="text-xs text-[#B8B4AC] mt-1.5 leading-relaxed">
            {mode === 'setup' &&
              'First-time security setup for your authorized administrator email. No default passwords exist.'}
            {mode === 'login' &&
              'Sign in with your authorized administrator email and password.'}
            {mode === 'otp' &&
              `Enter the 6-digit verification code sent to ${maskedEmail || 'your admin email'}. Expires in 5 minutes.`}
            {mode === 'forgot-email' &&
              'Enter your authorized administrator email to receive a password reset verification code.'}
            {mode === 'forgot-otp' &&
              'Enter the 6-digit reset verification code sent to your email address.'}
            {mode === 'forgot-new-password' &&
              'Choose a strong new password. All existing admin sessions will be invalidated.'}
          </p>
        </div>

        <div className="p-7 space-y-5">
          {/* Secret & Email Provider Configuration Notice */}
          {(!otpSecretConfigured ||
            (!emailConfigured && (mode === 'login' || mode === 'otp' || mode === 'forgot-email' || mode === 'forgot-otp')) ||
            (mode === 'setup' && !setupTokenConfigured)) && (
            <div
              role="alert"
              className="border border-[#E5B885] bg-[#FFF8EB] p-3.5 text-xs text-[#7A4B11] flex gap-2.5 items-start leading-relaxed"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#B45309]" />
              <div>
                <p className="font-semibold text-[#663C0C]">Server Security Configuration Incomplete</p>
                {!otpSecretConfigured && (
                  <p className="mt-1">
                    Missing <code className="font-mono">OTP_SECRET</code>: generate a 32-byte random secret with Node.js and set it in server environment secrets.
                  </p>
                )}
                {mode === 'setup' && !setupTokenConfigured && (
                  <p className="mt-1">
                    Initial setup is locked until <code className="font-mono">ADMIN_SETUP_TOKEN</code> (16+ chars) or <code className="font-mono">ADMIN_PASSWORD_HASH</code> is configured on the server.
                  </p>
                )}
                {!emailConfigured && (mode === 'login' || mode === 'otp' || mode === 'forgot-email' || mode === 'forgot-otp') && (
                  <p className="mt-1">
                    Missing email provider config: configure <code className="font-mono">RESEND_API_KEY</code> + <code className="font-mono">EMAIL_FROM</code> (or SMTP <code className="font-mono">EMAIL_HOST</code>/<code className="font-mono">EMAIL_PORT</code>/<code className="font-mono">EMAIL_USER</code>/<code className="font-mono">EMAIL_PASSWORD</code>) to deliver mandatory OTP codes.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Error & Info Feedback */}
          {errorMsg && (
            <div
              role="alert"
              className="border border-[#F5C2C2] bg-[#FEF2F2] p-3.5 text-xs text-[#9E2A2B] font-medium leading-relaxed"
            >
              {errorMsg}
            </div>
          )}
          {infoMsg && (
            <div
              role="status"
              className="border border-[#B8E2C8] bg-[#F0FDF4] p-3.5 text-xs text-[#166534] font-medium leading-relaxed flex gap-2 items-start"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{infoMsg}</span>
            </div>
          )}

          {/* MODE 1: FIRST-TIME SETUP */}
          {mode === 'setup' && (
            <form onSubmit={handleSetupSubmit} className="space-y-4">
              <div>
                <label htmlFor="setup-token" className="block text-xs font-medium text-[#222222] mb-1.5">
                  Server Setup Token
                </label>
                <input
                  id="setup-token"
                  type="password"
                  required
                  autoComplete="off"
                  value={setupToken}
                  onChange={(e) => setSetupToken(e.target.value)}
                  placeholder="Enter ADMIN_SETUP_TOKEN from server env"
                  className="w-full h-11 px-3.5 bg-[#FAF9F6] border border-[#CCC4B6] text-sm focus:border-[#111111] outline-none"
                />
              </div>
              <div>
                <label htmlFor="setup-email" className="block text-xs font-medium text-[#222222] mb-1.5">
                  Authorized Admin Email
                </label>
                <input
                  id="setup-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter authorized admin email"
                  className="w-full h-11 px-3.5 bg-[#FAF9F6] border border-[#CCC4B6] text-sm focus:border-[#111111] outline-none"
                />
              </div>

              <div>
                <label htmlFor="setup-password" className="block text-xs font-medium text-[#222222] mb-1.5">
                  Create Strong Password
                </label>
                <div className="relative">
                  <input
                    id="setup-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 10 characters"
                    className="w-full h-11 pl-3.5 pr-10 bg-[#FAF9F6] border border-[#CCC4B6] text-sm focus:border-[#111111] outline-none"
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
              </div>

              <div>
                <label htmlFor="setup-confirm" className="block text-xs font-medium text-[#222222] mb-1.5">
                  Confirm Password
                </label>
                <div className="relative">
                  <input
                    id="setup-confirm"
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full h-11 pl-3.5 pr-10 bg-[#FAF9F6] border border-[#CCC4B6] text-sm focus:border-[#111111] outline-none"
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
              </div>

              <ul className="space-y-1 bg-[#FAF9F6] border border-[#EAE5DA] p-3 text-[11px] text-[#555555]">
                {passwordChecks.map((rule) => (
                  <li key={rule.label} className={rule.met ? 'text-[#166534] font-medium' : ''}>
                    {rule.met ? '✓ ' : '• '}
                    {rule.label}
                  </li>
                ))}
              </ul>

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 bg-[#111111] text-[#F4F1EA] text-xs font-semibold tracking-[0.14em] uppercase hover:bg-[#2a2a2a] disabled:opacity-60 transition-colors"
              >
                {submitting ? 'Configuring...' : 'Save Admin Password'}
              </button>
            </form>
          )}

          {/* MODE 2: ADMIN LOGIN */}
          {mode === 'login' && (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label htmlFor="admin-email" className="block text-xs font-medium text-[#222222] mb-1.5">
                  Admin Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="admin-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter authorized admin email"
                    className="w-full h-11 pl-10 pr-3.5 bg-[#FAF9F6] border border-[#CCC4B6] text-sm focus:border-[#111111] outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="admin-password" className="block text-xs font-medium text-[#222222] mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter administrator password"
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
              </div>

              <div className="flex items-center justify-between pt-1">
                <label htmlFor="admin-remember" className="inline-flex items-center gap-2 text-xs text-[#444444] cursor-pointer">
                  <input
                    id="admin-remember"
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 accent-[#111111]"
                  />
                  Remember Me (7 days)
                </label>
                <button
                  type="button"
                  onClick={() => {
                    clearAlerts();
                    setMode('forgot-email');
                  }}
                  className="text-xs font-medium text-[#111111] underline underline-offset-4 hover:text-[#555555]"
                >
                  Forgot Password?
                </button>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 bg-[#111111] text-[#F4F1EA] text-xs font-semibold tracking-[0.14em] uppercase hover:bg-[#2a2a2a] disabled:opacity-60 transition-colors"
              >
                {submitting ? 'Signing In...' : 'Sign In'}
              </button>
            </form>
          )}

          {/* MODE 3: LOGIN 6-DIGIT OTP */}
          {mode === 'otp' && (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div>
                <label htmlFor="admin-otp" className="block text-xs font-medium text-[#222222] mb-1.5">
                  6-Digit Verification Code
                </label>
                <input
                  id="admin-otp"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  autoComplete="one-time-code"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full h-12 px-4 bg-[#FAF9F6] border border-[#CCC4B6] text-center font-mono text-2xl tracking-[0.35em] focus:border-[#111111] outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || otp.length !== 6}
                className="w-full h-11 bg-[#111111] text-[#F4F1EA] text-xs font-semibold tracking-[0.14em] uppercase hover:bg-[#2a2a2a] disabled:opacity-60 transition-colors"
              >
                {submitting ? 'Verifying Code...' : 'Verify & Open Dashboard'}
              </button>

              <div className="flex items-center justify-between pt-2 border-t border-[#EAE5DA] text-xs">
                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={resendCooldown > 0 || submitting}
                  className="inline-flex items-center gap-1.5 font-medium text-[#111111] disabled:text-[#888888]"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend OTP'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearAlerts();
                    setOtp('');
                    setChallengeId('');
                    setMode('login');
                  }}
                  className="text-[#555555] hover:text-[#111111] underline underline-offset-4"
                >
                  Back to Login
                </button>
              </div>
            </form>
          )}

          {/* MODE 4: FORGOT PASSWORD - EMAIL */}
          {mode === 'forgot-email' && (
            <form onSubmit={handleForgotEmailSubmit} className="space-y-4">
              <div>
                <label htmlFor="forgot-email" className="block text-xs font-medium text-[#222222] mb-1.5">
                  Authorized Admin Email
                </label>
                <input
                  id="forgot-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter authorized admin email"
                  className="w-full h-11 px-3.5 bg-[#FAF9F6] border border-[#CCC4B6] text-sm focus:border-[#111111] outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 bg-[#111111] text-[#F4F1EA] text-xs font-semibold tracking-[0.14em] uppercase hover:bg-[#2a2a2a] disabled:opacity-60 transition-colors"
              >
                {submitting ? 'Sending Code...' : 'Send Reset OTP'}
              </button>

              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={() => {
                    clearAlerts();
                    setMode('login');
                  }}
                  className="text-xs text-[#555555] hover:text-[#111111] underline underline-offset-4"
                >
                  Return to Sign In
                </button>
              </div>
            </form>
          )}

          {/* MODE 5: FORGOT PASSWORD - VERIFY RESET OTP */}
          {mode === 'forgot-otp' && (
            <form onSubmit={handleVerifyResetOtp} className="space-y-4">
              <div>
                <label htmlFor="reset-otp" className="block text-xs font-medium text-[#222222] mb-1.5">
                  6-Digit Reset Code
                </label>
                <input
                  id="reset-otp"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  autoComplete="one-time-code"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full h-12 px-4 bg-[#FAF9F6] border border-[#CCC4B6] text-center font-mono text-2xl tracking-[0.35em] focus:border-[#111111] outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || otp.length !== 6}
                className="w-full h-11 bg-[#111111] text-[#F4F1EA] text-xs font-semibold tracking-[0.14em] uppercase hover:bg-[#2a2a2a] disabled:opacity-60 transition-colors"
              >
                {submitting ? 'Verifying...' : 'Verify Reset Code'}
              </button>

              <div className="flex items-center justify-between pt-2 border-t border-[#EAE5DA] text-xs">
                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={resendCooldown > 0 || submitting}
                  className="inline-flex items-center gap-1.5 font-medium text-[#111111] disabled:text-[#888888]"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend Code'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearAlerts();
                    setOtp('');
                    setMode('login');
                  }}
                  className="text-[#555555] hover:text-[#111111] underline underline-offset-4"
                >
                  Cancel Reset
                </button>
              </div>
            </form>
          )}

          {/* MODE 6: FORGOT PASSWORD - NEW PASSWORD */}
          {mode === 'forgot-new-password' && (
            <form onSubmit={handleCompleteReset} className="space-y-4">
              <div>
                <label htmlFor="reset-new-password" className="block text-xs font-medium text-[#222222] mb-1.5">
                  New Password
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="reset-new-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter new strong password"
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
              </div>

              <div>
                <label htmlFor="reset-confirm-password" className="block text-xs font-medium text-[#222222] mb-1.5">
                  Confirm New Password
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="reset-confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm new password"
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
              </div>

              <ul className="space-y-1 bg-[#FAF9F6] border border-[#EAE5DA] p-3 text-[11px] text-[#555555]">
                {passwordChecks.map((rule) => (
                  <li key={rule.label} className={rule.met ? 'text-[#166534] font-medium' : ''}>
                    {rule.met ? '✓ ' : '• '}
                    {rule.label}
                  </li>
                ))}
              </ul>

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 bg-[#111111] text-[#F4F1EA] text-xs font-semibold tracking-[0.14em] uppercase hover:bg-[#2a2a2a] disabled:opacity-60 transition-colors"
              >
                {submitting ? 'Updating Password...' : 'Update Password & Return to Login'}
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Footer Note */}
      <p className="text-center text-[11px] text-[#777777]">
        Restricted to authorized AVEZQARIO administrators · Protected by encrypted HTTP-only sessions.
      </p>
    </section>
  );
}
