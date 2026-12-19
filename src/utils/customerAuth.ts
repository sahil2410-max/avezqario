export interface PasswordRuleCheck {
  id: string;
  label: string;
  met: boolean;
}

export interface FriendlyAuthError {
  code?: string;
  message: string;
  suggestRedirect?: boolean;
  suggestPasswordSignIn?: boolean;
  isUnauthorizedDomain?: boolean;
  isPopupBlocked?: boolean;
  isPopupClosed?: boolean;
}

export const CUSTOMER_PASSWORD_MIN_LENGTH = 8;
export const CUSTOMER_PASSWORD_MAX_LENGTH = 128;

export function normalizeEmailAddress(email: string): string {
  return String(email || '').trim().toLowerCase();
}

export function isValidEmailAddress(email: string): boolean {
  const normalized = normalizeEmailAddress(email);
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalized) && normalized.length <= 160;
}

export function getCustomerPasswordChecks(password: string): PasswordRuleCheck[] {
  const pw = String(password || '');
  return [
    {
      id: 'length',
      label: `At least ${CUSTOMER_PASSWORD_MIN_LENGTH} characters`,
      met: pw.length >= CUSTOMER_PASSWORD_MIN_LENGTH,
    },
    { id: 'upper', label: 'One uppercase letter (A-Z)', met: /[A-Z]/.test(pw) },
    { id: 'lower', label: 'One lowercase letter (a-z)', met: /[a-z]/.test(pw) },
    { id: 'number', label: 'One number (0-9)', met: /[0-9]/.test(pw) },
  ];
}

export function validateCustomerPasswordStrength(password: string): string | null {
  if (typeof password !== 'string' || password.length < CUSTOMER_PASSWORD_MIN_LENGTH) {
    return `Password must be at least ${CUSTOMER_PASSWORD_MIN_LENGTH} characters long.`;
  }
  if (password.length > CUSTOMER_PASSWORD_MAX_LENGTH) {
    return `Password must not exceed ${CUSTOMER_PASSWORD_MAX_LENGTH} characters.`;
  }
  if (!/[A-Z]/.test(password)) {
    return 'Password must include at least one uppercase letter.';
  }
  if (!/[a-z]/.test(password)) {
    return 'Password must include at least one lowercase letter.';
  }
  if (!/[0-9]/.test(password)) {
    return 'Password must include at least one number.';
  }
  return null;
}

export function validateRegistrationInput(input: {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
}): Record<'name' | 'email' | 'password' | 'confirmPassword', string | undefined> {
  const errors: Record<'name' | 'email' | 'password' | 'confirmPassword', string | undefined> = {
    name: undefined,
    email: undefined,
    password: undefined,
    confirmPassword: undefined,
  };

  const name = String(input.name || '').trim();
  if (name.length < 2) {
    errors.name = 'Enter your full name (at least 2 characters).';
  } else if (name.length > 120) {
    errors.name = 'Full name must be 120 characters or fewer.';
  }

  if (!isValidEmailAddress(input.email)) {
    errors.email = 'Enter a valid email address.';
  }

  const pwErr = validateCustomerPasswordStrength(input.password);
  if (pwErr) {
    errors.password = pwErr;
  }

  if (input.confirmPassword !== input.password) {
    errors.confirmPassword = 'Passwords do not match.';
  }

  return errors;
}

export function validateLoginInput(input: {
  email: string;
  password: string;
}): Record<'email' | 'password', string | undefined> {
  return {
    email: isValidEmailAddress(input.email) ? undefined : 'Enter a valid email address.',
    password: input.password && input.password.length > 0 ? undefined : 'Enter your password.',
  };
}

export function getFriendlyAuthError(err: unknown, hostname = 'localhost'): FriendlyAuthError {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : undefined;
  const rawMessage = err instanceof Error ? err.message : String(err || 'Authentication failed.');

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return {
        code,
        message: 'Invalid email address or password. Please check your credentials and try again.',
      };
    case 'auth/email-already-in-use':
      return {
        code,
        message:
          'An account with this email already exists. Please sign in or reset your password.',
        suggestPasswordSignIn: true,
      };
    case 'auth/invalid-email':
      return {
        code,
        message: 'Please enter a valid email address.',
      };
    case 'auth/weak-password':
      return {
        code,
        message: 'Password is too weak. Use at least 8 characters with uppercase, lowercase, and a number.',
      };
    case 'auth/too-many-requests':
      return {
        code,
        message: 'Too many attempts. Please wait a few minutes before trying again.',
      };
    case 'auth/user-disabled':
      return {
        code,
        message: 'This account has been disabled. Please contact AVEZQARIO support.',
      };
    case 'auth/popup-blocked':
      return {
        code,
        message:
          'Your browser blocked the Google Sign-In popup. Use redirect sign-in below or allow popups for this site.',
        suggestRedirect: true,
        isPopupBlocked: true,
      };
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return {
        code,
        message: 'Google Sign-In was cancelled before completion.',
        isPopupClosed: true,
      };
    case 'auth/unauthorized-domain':
      return {
        code,
        message: `Domain "${hostname}" is not authorized in Firebase Authentication. Add it under Firebase Console → Authentication → Settings → Authorized domains.`,
        isUnauthorizedDomain: true,
      };
    case 'auth/account-exists-with-different-credential':
      return {
        code,
        message:
          'An account already exists with this email using a different sign-in method (such as email and password). Sign in with your original method first.',
        suggestPasswordSignIn: true,
      };
    case 'auth/operation-not-allowed':
      return {
        code,
        message:
          'This sign-in method is not enabled in Firebase Authentication yet. Contact the store administrator to enable it.',
      };
    case 'auth/network-request-failed':
      return {
        code,
        message: 'Network error while contacting authentication servers. Check your connection and try again.',
      };
    case 'auth/requires-recent-login':
      return {
        code,
        message: 'For security, please sign out and sign back in before retrying this action.',
      };
    default:
      if (rawMessage.includes('unauthorized-domain')) {
        return {
          code: code || 'auth/unauthorized-domain',
          message: `Domain "${hostname}" is not authorized in Firebase Authentication.`,
          isUnauthorizedDomain: true,
        };
      }
      if (rawMessage.includes('popup-blocked')) {
        return {
          code: code || 'auth/popup-blocked',
          message: 'Your browser blocked the Google Sign-In popup. Use redirect sign-in below.',
          suggestRedirect: true,
          isPopupBlocked: true,
        };
      }
      return {
        code,
        message: rawMessage.replace(/^Firebase:\s*/i, '').replace(/\s*\(auth\/[^)]+\)\.?$/i, '').trim() || 'Authentication failed. Please try again.',
      };
  }
}
