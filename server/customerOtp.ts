import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const CUSTOMER_OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
export const CUSTOMER_OTP_RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds
export const CUSTOMER_OTP_MAX_ATTEMPTS = 5;
export const CUSTOMER_SEND_RATE_LIMIT = 5; // max OTP sends per email/IP per 15 min
export const CUSTOMER_SEND_WINDOW_MS = 15 * 60 * 1000;

export interface PendingCustomerRegistration {
  challengeId: string;
  name: string;
  email: string;
  passwordHash: string;
  otpHash: string;
  createdAt: number;
  expiresAt: number;
  lastSentAt: number;
  attempts: number;
  used: boolean;
}

interface RateBucket {
  count: number;
  resetAt: number;
}

interface PersistedCustomerOtpState {
  challenges: Record<string, PendingCustomerRegistration>;
  rateBuckets: Record<string, RateBucket>;
}

export function hashCustomerPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyCustomerPasswordScrypt(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derived, expectedBuf);
}

export function hashCustomerOtp(
  otp: string,
  challengeId: string,
  email: string,
  secret: string,
): string {
  return crypto
    .createHmac('sha256', secret)
    .update(`customer-signup|${challengeId}|${email.trim().toLowerCase()}|${otp.trim()}`)
    .digest('hex');
}

function constantTimeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function isValidCustomerEmail(email: string): boolean {
  const norm = email.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(norm) && norm.length <= 160;
}

export function validateCustomerSignupPassword(password: string): string | null {
  if (typeof password !== 'string' || password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (password.length > 128) {
    return 'Password must not exceed 128 characters.';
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

export class CustomerOtpManager {
  private readonly storePath: string | null;
  private readonly nowFn: () => number;
  private readonly otpSecretOverride?: string;
  private challenges = new Map<string, PendingCustomerRegistration>();
  private rateBuckets = new Map<string, RateBucket>();

  constructor(options?: {
    storePath?: string | null;
    nowFn?: () => number;
    otpSecretOverride?: string;
  }) {
    this.storePath =
      options?.storePath === undefined
        ? path.resolve(process.cwd(), '.data', 'customer-otp.json')
        : options.storePath;
    this.nowFn = options?.nowFn ?? (() => Date.now());
    this.otpSecretOverride = options?.otpSecretOverride;
    this.loadState();
  }

  public hasConfiguredSecret(): boolean {
    const secret = (this.otpSecretOverride ?? process.env.OTP_SECRET ?? '').trim();
    return secret.length >= 32;
  }

  private getSecret(): string {
    const secret = (this.otpSecretOverride ?? process.env.OTP_SECRET ?? '').trim();
    if (secret.length < 32) {
      throw new Error('OTP_SECRET is missing or shorter than 32 characters.');
    }
    return secret;
  }

  private loadState(): void {
    if (!this.storePath) return;
    try {
      if (!fs.existsSync(this.storePath)) return;
      const raw = JSON.parse(fs.readFileSync(this.storePath, 'utf8')) as Partial<PersistedCustomerOtpState>;
      const now = this.nowFn();
      for (const [id, ch] of Object.entries(raw.challenges || {})) {
        if (ch && !ch.used && typeof ch.expiresAt === 'number' && ch.expiresAt > now) {
          this.challenges.set(id, ch);
        }
      }
      for (const [key, b] of Object.entries(raw.rateBuckets || {})) {
        if (b && typeof b.resetAt === 'number' && b.resetAt > now) {
          this.rateBuckets.set(key, b);
        }
      }
    } catch {
      // start clean if unreadable
    }
  }

  private pruneAndSave(): void {
    const now = this.nowFn();
    for (const [id, ch] of this.challenges.entries()) {
      if (ch.used || now > ch.expiresAt) {
        this.challenges.delete(id);
      }
    }
    for (const [key, b] of this.rateBuckets.entries()) {
      if (now >= b.resetAt) {
        this.rateBuckets.delete(key);
      }
    }
    if (!this.storePath) return;
    try {
      const dir = path.dirname(this.storePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
      }
      const tmp = `${this.storePath}.${crypto.randomBytes(4).toString('hex')}.tmp`;
      const payload: PersistedCustomerOtpState = {
        challenges: Object.fromEntries(this.challenges.entries()),
        rateBuckets: Object.fromEntries(this.rateBuckets.entries()),
      };
      fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), { mode: 0o600 });
      fs.renameSync(tmp, this.storePath);
    } catch {
      // non-fatal on read-only FS
    }
  }

  public checkSendRateLimit(rateKey: string): { ok: true } | { ok: false; retryAfterSec: number } {
    const now = this.nowFn();
    const existing = this.rateBuckets.get(rateKey);
    if (existing && existing.resetAt > now && existing.count >= CUSTOMER_SEND_RATE_LIMIT) {
      return { ok: false, retryAfterSec: Math.ceil((existing.resetAt - now) / 1000) };
    }
    if (!existing || existing.resetAt <= now) {
      this.rateBuckets.set(rateKey, { count: 1, resetAt: now + CUSTOMER_SEND_WINDOW_MS });
    } else {
      existing.count += 1;
    }
    this.pruneAndSave();
    return { ok: true };
  }

  public createChallenge(params: {
    name: string;
    email: string;
    password: string;
  }): { challengeId: string; otp: string; expiresAt: number } {
    const now = this.nowFn();
    const normalizedEmail = params.email.trim().toLowerCase();
    // Invalidate older pending challenges for the same email
    for (const [id, ch] of this.challenges.entries()) {
      if (ch.email === normalizedEmail) {
        this.challenges.delete(id);
      }
    }
    const challengeId = `cotp_${crypto.randomBytes(16).toString('hex')}`;
    const otp = String(crypto.randomInt(100000, 1000000));
    const otpHash = hashCustomerOtp(otp, challengeId, normalizedEmail, this.getSecret());
    const passwordHash = hashCustomerPasswordScrypt(params.password);
    const expiresAt = now + CUSTOMER_OTP_TTL_MS;

    this.challenges.set(challengeId, {
      challengeId,
      name: params.name.trim(),
      email: normalizedEmail,
      passwordHash,
      otpHash,
      createdAt: now,
      expiresAt,
      lastSentAt: now,
      attempts: 0,
      used: false,
    });
    this.pruneAndSave();
    return { challengeId, otp, expiresAt };
  }

  public invalidateChallenge(challengeId: string): void {
    if (this.challenges.delete(challengeId)) {
      this.pruneAndSave();
    }
  }

  public prepareResend(
    challengeId: string,
  ):
    | { ok: true; name: string; email: string; otp: string; cooldownRemainingSec: number }
    | { ok: false; status: number; error: string; cooldownRemainingSec?: number } {
    const now = this.nowFn();
    const ch = this.challenges.get(challengeId);
    if (!ch || ch.used || now > ch.expiresAt) {
      if (ch) {
        this.challenges.delete(challengeId);
        this.pruneAndSave();
      }
      return {
        ok: false,
        status: 400,
        error: 'Verification session expired. Please submit the registration form again.',
      };
    }
    const elapsed = now - ch.lastSentAt;
    if (elapsed < CUSTOMER_OTP_RESEND_COOLDOWN_MS) {
      const rem = Math.ceil((CUSTOMER_OTP_RESEND_COOLDOWN_MS - elapsed) / 1000);
      return {
        ok: false,
        status: 429,
        error: `Please wait ${rem}s before requesting a new verification code.`,
        cooldownRemainingSec: rem,
      };
    }
    const otp = String(crypto.randomInt(100000, 1000000));
    ch.otpHash = hashCustomerOtp(otp, ch.challengeId, ch.email, this.getSecret());
    ch.expiresAt = now + CUSTOMER_OTP_TTL_MS;
    ch.lastSentAt = now;
    ch.attempts = 0;
    this.pruneAndSave();
    return {
      ok: true,
      name: ch.name,
      email: ch.email,
      otp,
      cooldownRemainingSec: Math.ceil(CUSTOMER_OTP_RESEND_COOLDOWN_MS / 1000),
    };
  }

  public verifyChallenge(
    challengeId: string,
    otpInput: string,
    passwordInput?: string,
  ):
    | { ok: true; name: string; email: string; passwordHash: string }
    | { ok: false; status: number; error: string } {
    const now = this.nowFn();
    const ch = this.challenges.get(challengeId);
    if (!ch) {
      return { ok: false, status: 401, error: 'Invalid or expired verification session.' };
    }
    if (ch.used) {
      return { ok: false, status: 401, error: 'This verification code has already been used.' };
    }
    if (now > ch.expiresAt) {
      this.challenges.delete(challengeId);
      this.pruneAndSave();
      return {
        ok: false,
        status: 401,
        error: 'Verification code has expired. Please request a new code.',
      };
    }
    if (ch.attempts >= CUSTOMER_OTP_MAX_ATTEMPTS) {
      this.challenges.delete(challengeId);
      this.pruneAndSave();
      return {
        ok: false,
        status: 401,
        error: 'Maximum verification attempts exceeded. Please restart registration.',
      };
    }

    const cleanedOtp = otpInput.trim();
    if (!/^[0-9]{6}$/.test(cleanedOtp)) {
      ch.attempts += 1;
      if (ch.attempts >= CUSTOMER_OTP_MAX_ATTEMPTS) {
        this.challenges.delete(challengeId);
        this.pruneAndSave();
        return {
          ok: false,
          status: 401,
          error: 'Maximum verification attempts exceeded. Please restart registration.',
        };
      }
      this.pruneAndSave();
      return {
        ok: false,
        status: 401,
        error: `Enter the 6-digit verification code. ${CUSTOMER_OTP_MAX_ATTEMPTS - ch.attempts} attempt(s) remaining.`,
      };
    }

    const candidateHash = hashCustomerOtp(cleanedOtp, ch.challengeId, ch.email, this.getSecret());
    if (!constantTimeEqualHex(candidateHash, ch.otpHash)) {
      ch.attempts += 1;
      if (ch.attempts >= CUSTOMER_OTP_MAX_ATTEMPTS) {
        this.challenges.delete(challengeId);
        this.pruneAndSave();
        return {
          ok: false,
          status: 401,
          error: 'Maximum verification attempts exceeded. Please restart registration.',
        };
      }
      this.pruneAndSave();
      return {
        ok: false,
        status: 401,
        error: `Incorrect verification code. ${CUSTOMER_OTP_MAX_ATTEMPTS - ch.attempts} attempt(s) remaining.`,
      };
    }

    if (passwordInput !== undefined) {
      if (!passwordInput || !verifyCustomerPasswordScrypt(passwordInput, ch.passwordHash)) {
        return {
          ok: false,
          status: 401,
          error: 'Password does not match the password used when starting registration.',
        };
      }
    }

    ch.used = true;
    this.challenges.delete(ch.challengeId);
    this.pruneAndSave();
    return {
      ok: true,
      name: ch.name,
      email: ch.email,
      passwordHash: ch.passwordHash,
    };
  }
}

export function buildCustomerOtpEmailContent(params: {
  name: string;
  otp: string;
}): { subject: string; html: string; text: string } {
  const safeName = params.name
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
  const subject = 'Your AVEZQARIO Verification Code';
  const html = `
  <!doctype html>
  <html>
    <body style="margin:0;padding:32px 16px;background:#F4F1EA;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111111;">
      <div style="max-width:520px;margin:0 auto;background:#FFFFFF;border:1px solid #DDD7CB;">
        <div style="background:#111111;color:#F4F1EA;padding:24px 28px;text-align:center;">
          <p style="margin:0;font-size:18px;font-weight:700;letter-spacing:0.22em;">AVEZQARIO</p>
          <p style="margin:6px 0 0;font-size:11px;letter-spacing:0.16em;color:#B5A58D;">EMAIL VERIFICATION</p>
        </div>
        <div style="padding:32px 28px;">
          <h1 style="margin:0 0 12px;font-size:20px;color:#111111;">Verify your email, ${safeName}</h1>
          <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#555555;">
            Enter the 6-digit verification code below to complete your AVEZQARIO account registration.
          </p>
          <div style="background:#F4F1EA;border:1px solid #DDD7CB;padding:20px;text-align:center;margin-bottom:24px;">
            <p style="margin:0 0 6px;font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#666666;">Verification Code</p>
            <p style="margin:0;font-family:monospace;font-size:32px;font-weight:700;letter-spacing:0.24em;color:#111111;">${params.otp}</p>
          </div>
          <p style="margin:0;font-size:12px;line-height:1.6;color:#666666;">
            This code expires in <strong>5 minutes</strong> and can only be used once. Do not share this code with anyone.
          </p>
        </div>
      </div>
    </body>
  </html>`;
  const text = `AVEZQARIO - Email Verification\n\nHi ${params.name},\n\nYour 6-digit verification code is: ${params.otp}\n\nThis code expires in 5 minutes and can only be used once. Do not share this code with anyone.`;
  return { subject, html, text };
}
