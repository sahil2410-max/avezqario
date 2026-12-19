import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
export const OTP_RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds
export const OTP_MAX_ATTEMPTS = 5;
export const LOGIN_MAX_FAILURES = 5;
export const LOGIN_LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes
export const SESSION_TTL_SHORT_MS = 12 * 60 * 60 * 1000; // 12 hours
export const SESSION_TTL_REMEMBER_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
export const RESET_TOKEN_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const ADMIN_COOKIE_NAME = 'avezqario_admin_session';
export const ADMIN_CSRF_HEADER_NAME = 'x-requested-with';
export const ADMIN_CSRF_HEADER_VALUE = 'AVEZQARIO-Admin';
export const SETUP_TOKEN_MIN_LENGTH = 16;

const DEFAULT_ALLOWED_ADMIN = 'shiventerprise.business@gmail.com';

export type OtpPurpose = 'login' | 'reset';

export interface OtpChallenge {
  id: string;
  email: string;
  purpose: OtpPurpose;
  rememberMe: boolean;
  otpHash: string;
  createdAt: number;
  expiresAt: number;
  lastSentAt: number;
  attempts: number;
  used: boolean;
}

export interface ResetAuthorization {
  tokenHash: string;
  email: string;
  expiresAt: number;
  used: boolean;
}

export interface LoginRateRecord {
  failures: number;
  lockedUntil: number;
  lastFailureAt: number;
}

export interface PersistedAdminAuthState {
  passwordHash: string | null;
  sessionVersion: number;
  updatedAt: string | null;
  revokedTokens?: Record<string, number>;
  loginFailures?: Record<string, LoginRateRecord>;
  challenges?: Record<string, OtpChallenge>;
  resetTokens?: Record<string, ResetAuthorization>;
}

export interface AdminSessionPayload {
  email: string;
  v: number;
  iat: number;
  exp: number;
  rememberMe: boolean;
}

export function getAdminAllowlist(): string[] {
  const configured = process.env.ADMIN_EMAIL?.trim();
  const source = configured && configured.length > 0 ? configured : DEFAULT_ALLOWED_ADMIN;
  const parsed = source
    .split(',')
    .map((e) => e.trim().replace(/^["']|["']$/g, '').trim().toLowerCase())
    .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e !== 'sahil.ishitech@gmail.com');
  return parsed.length > 0 ? parsed : [DEFAULT_ALLOWED_ADMIN];
}

export function isAuthorizedAdminEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  return getAdminAllowlist().includes(normalized);
}

export function isOtpSecretConfigured(): boolean {
  const envSecret = process.env.OTP_SECRET?.trim() || '';
  return envSecret.length >= 32;
}

export function isSetupTokenConfigured(): boolean {
  const token = process.env.ADMIN_SETUP_TOKEN?.trim() || '';
  return token.length >= SETUP_TOKEN_MIN_LENGTH;
}

export function getOtpSecret(): string {
  const envSecret = process.env.OTP_SECRET?.trim() || '';
  if (envSecret.length < 32) {
    throw new Error('OTP_SECRET is missing or shorter than 32 characters.');
  }
  return envSecret;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPasswordHash(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derived, expectedBuf);
}

export function validatePasswordStrength(password: string): string | null {
  if (typeof password !== 'string' || password.length < 10) {
    return 'Password must be at least 10 characters long.';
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
  if (!/[^A-Za-z0-9]/.test(password)) {
    return 'Password must include at least one special character.';
  }
  return null;
}

export function generateSixDigitOtp(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function hashOtp(
  otp: string,
  challengeId: string,
  email: string,
  purpose: OtpPurpose,
  secret = getOtpSecret(),
): string {
  return crypto
    .createHmac('sha256', secret)
    .update(`${purpose}|${challengeId}|${email.trim().toLowerCase()}|${otp.trim()}`)
    .digest('hex');
}

export function hashResetToken(resetToken: string, secret = getOtpSecret()): string {
  return crypto.createHmac('sha256', secret).update(`reset:${resetToken}`).digest('hex');
}

export function hashTokenId(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function constantTimeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function signAdminSessionToken(
  payload: AdminSessionPayload,
  secret = getOtpSecret(),
): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyAdminSessionToken(
  token: string,
  expectedSessionVersion: number,
  now = Date.now(),
  secret = getOtpSecret(),
): AdminSessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  if (!constantTimeEqualHex(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as AdminSessionPayload;
    if (!parsed || typeof parsed.email !== 'string') return null;
    if (!isAuthorizedAdminEmail(parsed.email)) return null;
    if (parsed.v !== expectedSessionVersion) return null;
    if (typeof parsed.exp !== 'number' || now >= parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function parseCookies(cookieHeader?: string): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

export class AdminAuthManager {
  private readonly storePath: string | null;
  private state: PersistedAdminAuthState;
  private challenges = new Map<string, OtpChallenge>();
  private resetTokens = new Map<string, ResetAuthorization>();
  private loginFailures = new Map<string, LoginRateRecord>();
  private revokedTokenHashes = new Map<string, number>();
  private nowFn: () => number;
  private otpSecretOverride?: string;
  private setupTokenOverride?: string;

  constructor(options?: {
    storePath?: string | null;
    nowFn?: () => number;
    otpSecretOverride?: string;
    setupTokenOverride?: string;
  }) {
    this.storePath =
      options?.storePath === undefined
        ? path.resolve(process.cwd(), '.data', 'admin-auth.json')
        : options.storePath;
    this.nowFn = options?.nowFn ?? (() => Date.now());
    this.otpSecretOverride = options?.otpSecretOverride;
    this.setupTokenOverride = options?.setupTokenOverride;
    this.state = this.loadState();
    this.hydrateSecurityMaps();
  }

  private getSecret(): string {
    return this.otpSecretOverride || getOtpSecret();
  }

  private getExpectedSetupToken(): string {
    return (this.setupTokenOverride ?? process.env.ADMIN_SETUP_TOKEN ?? '').trim();
  }

  public hasConfiguredSecret(): boolean {
    return (
      Boolean(this.otpSecretOverride && this.otpSecretOverride.length >= 32) ||
      isOtpSecretConfigured()
    );
  }

  public hasConfiguredSetupToken(): boolean {
    return this.getExpectedSetupToken().length >= SETUP_TOKEN_MIN_LENGTH;
  }

  private loadState(): PersistedAdminAuthState {
    if (!this.storePath) {
      return { passwordHash: null, sessionVersion: 1, updatedAt: null };
    }
    try {
      if (fs.existsSync(this.storePath)) {
        const raw = JSON.parse(fs.readFileSync(this.storePath, 'utf8')) as Partial<PersistedAdminAuthState>;
        return {
          passwordHash: typeof raw.passwordHash === 'string' ? raw.passwordHash : null,
          sessionVersion:
            typeof raw.sessionVersion === 'number' && raw.sessionVersion >= 1
              ? raw.sessionVersion
              : 1,
          updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : null,
          revokedTokens:
            raw.revokedTokens && typeof raw.revokedTokens === 'object' ? raw.revokedTokens : {},
          loginFailures:
            raw.loginFailures && typeof raw.loginFailures === 'object' ? raw.loginFailures : {},
          challenges:
            raw.challenges && typeof raw.challenges === 'object' ? raw.challenges : {},
          resetTokens:
            raw.resetTokens && typeof raw.resetTokens === 'object' ? raw.resetTokens : {},
        };
      }
    } catch {
      // fallback to clean state
    }
    return { passwordHash: null, sessionVersion: 1, updatedAt: null };
  }

  private hydrateSecurityMaps(): void {
    const now = this.nowFn();
    for (const [hash, exp] of Object.entries(this.state.revokedTokens || {})) {
      if (typeof exp === 'number' && exp > now) {
        this.revokedTokenHashes.set(hash, exp);
      }
    }
    for (const [key, rec] of Object.entries(this.state.loginFailures || {})) {
      if (
        rec &&
        typeof rec.failures === 'number' &&
        (rec.lockedUntil > now || now - rec.lastFailureAt <= LOGIN_LOCKOUT_MS)
      ) {
        this.loginFailures.set(key, rec);
      }
    }
    for (const [id, ch] of Object.entries(this.state.challenges || {})) {
      if (ch && !ch.used && typeof ch.expiresAt === 'number' && ch.expiresAt > now) {
        this.challenges.set(id, ch);
      }
    }
    for (const [hash, rt] of Object.entries(this.state.resetTokens || {})) {
      if (rt && !rt.used && typeof rt.expiresAt === 'number' && rt.expiresAt > now) {
        this.resetTokens.set(hash, rt);
      }
    }
  }

  private pruneExpired(): void {
    const now = this.nowFn();
    for (const [hash, exp] of this.revokedTokenHashes.entries()) {
      if (now >= exp) this.revokedTokenHashes.delete(hash);
    }
    for (const [key, rec] of this.loginFailures.entries()) {
      if (rec.lockedUntil <= now && now - rec.lastFailureAt > LOGIN_LOCKOUT_MS) {
        this.loginFailures.delete(key);
      }
    }
    for (const [id, ch] of this.challenges.entries()) {
      if (ch.used || now > ch.expiresAt) {
        this.challenges.delete(id);
      }
    }
    for (const [hash, rt] of this.resetTokens.entries()) {
      if (rt.used || now > rt.expiresAt) {
        this.resetTokens.delete(hash);
      }
    }
  }

  private saveState(): void {
    if (!this.storePath) return;
    this.pruneExpired();
    const persisted: PersistedAdminAuthState = {
      passwordHash: this.state.passwordHash,
      sessionVersion: this.state.sessionVersion,
      updatedAt: this.state.updatedAt,
      revokedTokens: Object.fromEntries(this.revokedTokenHashes.entries()),
      loginFailures: Object.fromEntries(this.loginFailures.entries()),
      challenges: Object.fromEntries(this.challenges.entries()),
      resetTokens: Object.fromEntries(this.resetTokens.entries()),
    };
    const dir = path.dirname(this.storePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    }
    const tmpPath = `${this.storePath}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(persisted, null, 2), { mode: 0o600 });
    fs.renameSync(tmpPath, this.storePath);
  }

  public isSetupRequired(): boolean {
    const hasEnvPassword = Boolean(
      process.env.ADMIN_PASSWORD?.trim() || process.env.ADMIN_PASSWORD_HASH?.trim(),
    );
    return !this.state.passwordHash && !hasEnvPassword;
  }

  public getSessionVersion(): number {
    return this.state.sessionVersion;
  }

  public verifySetupToken(providedToken: string | undefined): { ok: true } | { ok: false; status: number; error: string } {
    const expected = this.getExpectedSetupToken();
    if (expected.length < SETUP_TOKEN_MIN_LENGTH) {
      return {
        ok: false,
        status: 403,
        error:
          'Initial admin setup endpoint is locked. Set ADMIN_SETUP_TOKEN (16+ chars) or ADMIN_PASSWORD_HASH on the server to provision the administrator account.',
      };
    }
    const candidate = String(providedToken || '').trim();
    if (!candidate || !constantTimeEqualHex(candidate, expected)) {
      return {
        ok: false,
        status: 403,
        error: 'Invalid administrator setup token.',
      };
    }
    return { ok: true };
  }

  public claimInitialPassword(
    email: string,
    password: string,
    setupToken?: string,
  ): { ok: true } | { ok: false; status: number; error: string } {
    if (!this.isSetupRequired()) {
      return { ok: false, status: 403, error: 'Admin password has already been configured.' };
    }
    const tokenCheck = this.verifySetupToken(setupToken);
    if (!tokenCheck.ok) {
      return tokenCheck;
    }
    if (!isAuthorizedAdminEmail(email)) {
      return { ok: false, status: 403, error: 'Access denied. Unauthorized administrator email.' };
    }
    const strengthErr = validatePasswordStrength(password);
    if (strengthErr) {
      return { ok: false, status: 400, error: strengthErr };
    }
    this.state.passwordHash = hashPassword(password);
    this.state.sessionVersion += 1;
    this.state.updatedAt = new Date(this.nowFn()).toISOString();
    this.saveState();
    return { ok: true };
  }

  private verifyAdminPassword(password: string): boolean {
    if (this.state.passwordHash) {
      return verifyPasswordHash(password, this.state.passwordHash);
    }
    const envHash = process.env.ADMIN_PASSWORD_HASH?.trim();
    if (envHash) {
      return verifyPasswordHash(password, envHash);
    }
    const envPass = process.env.ADMIN_PASSWORD?.trim();
    if (envPass) {
      const a = Buffer.from(password, 'utf8');
      const b = Buffer.from(envPass, 'utf8');
      return a.length === b.length && crypto.timingSafeEqual(a, b);
    }
    return false;
  }

  public checkLoginCredentials(
    email: string,
    password: string,
    rateKey: string,
  ): { ok: true; normalizedEmail: string } | { ok: false; status: number; error: string } {
    const now = this.nowFn();
    const rate = this.loginFailures.get(rateKey);
    if (rate && rate.lockedUntil > now) {
      const waitSec = Math.ceil((rate.lockedUntil - now) / 1000);
      return {
        ok: false,
        status: 429,
        error: `Too many failed login attempts. Try again in ${waitSec}s.`,
      };
    }

    if (this.isSetupRequired()) {
      return {
        ok: false,
        status: 409,
        error: 'Initial admin password setup is required before signing in.',
      };
    }

    const normalizedEmail = email.trim().toLowerCase();
    const emailOk = isAuthorizedAdminEmail(normalizedEmail);
    const passOk = this.verifyAdminPassword(password);

    if (!emailOk || !passOk) {
      const expiredLockout = Boolean(rate && rate.lockedUntil > 0 && rate.lockedUntil <= now);
      const staleWindow = Boolean(rate && now - rate.lastFailureAt > LOGIN_LOCKOUT_MS);
      const prevFailures = !rate || expiredLockout || staleWindow ? 0 : rate.failures;
      const nextFailures = prevFailures + 1;
      const lockedUntil = nextFailures >= LOGIN_MAX_FAILURES ? now + LOGIN_LOCKOUT_MS : 0;
      this.loginFailures.set(rateKey, { failures: nextFailures, lockedUntil, lastFailureAt: now });
      this.saveState();
      return {
        ok: false,
        status: 401,
        error: 'Invalid administrator credentials or unauthorized email.',
      };
    }

    if (this.loginFailures.delete(rateKey)) {
      this.saveState();
    }
    return { ok: true, normalizedEmail };
  }

  public createOtpChallenge(params: {
    email: string;
    purpose: OtpPurpose;
    rememberMe?: boolean;
  }): { challengeId: string; otp: string; expiresAt: number } {
    const now = this.nowFn();
    const normalizedEmail = params.email.trim().toLowerCase();
    for (const [id, ch] of this.challenges.entries()) {
      if (ch.email === normalizedEmail && ch.purpose === params.purpose) {
        this.challenges.delete(id);
      }
    }
    const challengeId = `otp_${crypto.randomBytes(16).toString('hex')}`;
    const otp = generateSixDigitOtp();
    const otpHash = hashOtp(otp, challengeId, normalizedEmail, params.purpose, this.getSecret());
    const expiresAt = now + OTP_TTL_MS;

    this.challenges.set(challengeId, {
      id: challengeId,
      email: normalizedEmail,
      purpose: params.purpose,
      rememberMe: Boolean(params.rememberMe),
      otpHash,
      createdAt: now,
      expiresAt,
      lastSentAt: now,
      attempts: 0,
      used: false,
    });
    this.saveState();
    return { challengeId, otp, expiresAt };
  }

  public invalidateChallenge(challengeId: string): void {
    if (this.challenges.delete(challengeId)) {
      this.saveState();
    }
  }

  public prepareResendOtp(
    challengeId: string,
  ):
    | { ok: true; email: string; purpose: OtpPurpose; otp: string; cooldownRemainingSec: number }
    | { ok: false; status: number; error: string; cooldownRemainingSec?: number } {
    const now = this.nowFn();
    const ch = this.challenges.get(challengeId);
    if (!ch || ch.used || now > ch.expiresAt) {
      if (ch) {
        this.challenges.delete(challengeId);
        this.saveState();
      }
      return { ok: false, status: 400, error: 'Verification session expired. Please restart login.' };
    }
    const elapsed = now - ch.lastSentAt;
    if (elapsed < OTP_RESEND_COOLDOWN_MS) {
      const rem = Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsed) / 1000);
      return {
        ok: false,
        status: 429,
        error: `Please wait ${rem}s before requesting another verification code.`,
        cooldownRemainingSec: rem,
      };
    }

    const otp = generateSixDigitOtp();
    ch.otpHash = hashOtp(otp, ch.id, ch.email, ch.purpose, this.getSecret());
    ch.expiresAt = now + OTP_TTL_MS;
    ch.lastSentAt = now;
    ch.attempts = 0;
    this.saveState();

    return {
      ok: true,
      email: ch.email,
      purpose: ch.purpose,
      otp,
      cooldownRemainingSec: Math.ceil(OTP_RESEND_COOLDOWN_MS / 1000),
    };
  }

  public verifyOtpChallenge(
    challengeId: string,
    otpInput: string,
    expectedPurpose: OtpPurpose,
  ):
    | { ok: true; email: string; rememberMe: boolean; resetToken?: string }
    | { ok: false; status: number; error: string } {
    const now = this.nowFn();
    const ch = this.challenges.get(challengeId);
    if (!ch || ch.purpose !== expectedPurpose) {
      return { ok: false, status: 401, error: 'Invalid or expired verification session.' };
    }
    if (ch.used) {
      return { ok: false, status: 401, error: 'This verification code has already been used.' };
    }
    if (now > ch.expiresAt) {
      this.challenges.delete(challengeId);
      this.saveState();
      return { ok: false, status: 401, error: 'Verification code has expired. Please request a new code.' };
    }
    if (ch.attempts >= OTP_MAX_ATTEMPTS) {
      this.challenges.delete(challengeId);
      this.saveState();
      return { ok: false, status: 401, error: 'Maximum OTP attempts exceeded. Verification code invalidated.' };
    }

    const cleanedOtp = otpInput.trim();
    if (!/^[0-9]{6}$/.test(cleanedOtp)) {
      ch.attempts += 1;
      if (ch.attempts >= OTP_MAX_ATTEMPTS) {
        this.challenges.delete(challengeId);
        this.saveState();
        return { ok: false, status: 401, error: 'Maximum OTP attempts exceeded. Verification code invalidated.' };
      }
      this.saveState();
      return {
        ok: false,
        status: 401,
        error: `Enter the 6-digit verification code. ${OTP_MAX_ATTEMPTS - ch.attempts} attempt(s) remaining.`,
      };
    }

    const candidateHash = hashOtp(cleanedOtp, ch.id, ch.email, ch.purpose, this.getSecret());
    if (!constantTimeEqualHex(candidateHash, ch.otpHash)) {
      ch.attempts += 1;
      if (ch.attempts >= OTP_MAX_ATTEMPTS) {
        this.challenges.delete(challengeId);
        this.saveState();
        return { ok: false, status: 401, error: 'Maximum OTP attempts exceeded. Verification code invalidated.' };
      }
      this.saveState();
      return {
        ok: false,
        status: 401,
        error: `Incorrect verification code. ${OTP_MAX_ATTEMPTS - ch.attempts} attempt(s) remaining.`,
      };
    }

    // Consume single-use OTP
    ch.used = true;
    this.challenges.delete(ch.id);

    if (expectedPurpose === 'reset') {
      for (const [hash, rt] of this.resetTokens.entries()) {
        if (rt.email === ch.email) {
          this.resetTokens.delete(hash);
        }
      }
      const resetToken = `rst_${crypto.randomBytes(24).toString('hex')}`;
      const tokenHash = hashResetToken(resetToken, this.getSecret());
      this.resetTokens.set(tokenHash, {
        tokenHash,
        email: ch.email,
        expiresAt: now + RESET_TOKEN_TTL_MS,
        used: false,
      });
      this.saveState();
      return { ok: true, email: ch.email, rememberMe: false, resetToken };
    }

    this.saveState();
    return { ok: true, email: ch.email, rememberMe: ch.rememberMe };
  }

  public issueSessionToken(
    email: string,
    rememberMe: boolean,
  ): { token: string; maxAgeMs: number; expiresAt: number } {
    const now = this.nowFn();
    const maxAgeMs = rememberMe ? SESSION_TTL_REMEMBER_MS : SESSION_TTL_SHORT_MS;
    const expiresAt = now + maxAgeMs;
    const payload: AdminSessionPayload = {
      email: email.trim().toLowerCase(),
      v: this.state.sessionVersion,
      iat: now,
      exp: expiresAt,
      rememberMe,
    };
    const token = signAdminSessionToken(payload, this.getSecret());
    return { token, maxAgeMs, expiresAt };
  }

  public verifySessionToken(token: string): AdminSessionPayload | null {
    if (!this.hasConfiguredSecret()) return null;
    const now = this.nowFn();
    for (const [hash, exp] of this.revokedTokenHashes.entries()) {
      if (now >= exp) this.revokedTokenHashes.delete(hash);
    }
    if (!token) return null;
    const tokenHash = hashTokenId(token);
    if (this.revokedTokenHashes.has(tokenHash)) {
      return null;
    }
    return verifyAdminSessionToken(token, this.state.sessionVersion, now, this.getSecret());
  }

  public revokeSessionToken(token: string): void {
    if (!token || !this.hasConfiguredSecret()) return;
    const decoded = verifyAdminSessionToken(token, this.state.sessionVersion, this.nowFn(), this.getSecret());
    const exp = decoded?.exp ?? this.nowFn() + SESSION_TTL_REMEMBER_MS;
    this.revokedTokenHashes.set(hashTokenId(token), exp);
    this.saveState();
  }

  public revokeAllSessions(): void {
    this.state.sessionVersion += 1;
    this.state.updatedAt = new Date(this.nowFn()).toISOString();
    this.saveState();
  }

  public completePasswordReset(
    resetToken: string,
    newPassword: string,
  ): { ok: true } | { ok: false; status: number; error: string } {
    const now = this.nowFn();
    let tokenHash: string;
    try {
      tokenHash = hashResetToken(resetToken, this.getSecret());
    } catch {
      return { ok: false, status: 503, error: 'OTP_SECRET is not configured on the server.' };
    }
    const rec = this.resetTokens.get(tokenHash);
    if (!rec || rec.used || now > rec.expiresAt) {
      this.resetTokens.delete(tokenHash);
      this.saveState();
      return { ok: false, status: 401, error: 'Password reset session is invalid or expired.' };
    }
    if (!isAuthorizedAdminEmail(rec.email)) {
      this.resetTokens.delete(tokenHash);
      this.saveState();
      return { ok: false, status: 403, error: 'Unauthorized administrator account.' };
    }
    const strengthErr = validatePasswordStrength(newPassword);
    if (strengthErr) {
      return { ok: false, status: 400, error: strengthErr };
    }

    this.state.passwordHash = hashPassword(newPassword);
    this.state.sessionVersion += 1;
    this.state.updatedAt = new Date(now).toISOString();

    rec.used = true;
    for (const [hash, rt] of this.resetTokens.entries()) {
      if (rt.email === rec.email) {
        this.resetTokens.delete(hash);
      }
    }
    for (const [id, ch] of this.challenges.entries()) {
      if (ch.email === rec.email) {
        this.challenges.delete(id);
      }
    }
    this.saveState();
    return { ok: true };
  }
}

export function isAllowedAdminCsrfRequest(params: {
  origin?: string;
  host?: string;
  forwardedHost?: string;
  secFetchSite?: string;
  appUrl?: string;
  allowedOriginsEnv?: string;
  customHeader?: string;
  requireCustomHeader?: boolean;
  isProduction?: boolean;
}): boolean {
  const secFetchSite = (params.secFetchSite || '').trim().toLowerCase();
  const origin = (params.origin || '').trim();
  const customHeader = (params.customHeader || '').trim();

  if (secFetchSite === 'cross-site') {
    return false;
  }

  if (params.requireCustomHeader && customHeader !== ADMIN_CSRF_HEADER_VALUE) {
    return false;
  }

  if (!origin) {
    // Reject requests missing Origin in production unless explicitly marked same-origin by the browser.
    if (params.isProduction) {
      return secFetchSite === 'same-origin';
    }
    // Outside production, require either browser same-origin signal or the explicit anti-CSRF header.
    return secFetchSite === 'same-origin' || customHeader === ADMIN_CSRF_HEADER_VALUE;
  }

  let originUrl: URL;
  try {
    originUrl = new URL(origin);
  } catch {
    return false;
  }
  const originHost = originUrl.host.toLowerCase();

  const allowedHosts = new Set<string>();
  const addHost = (raw?: string) => {
    if (!raw) return;
    for (const part of raw.split(',')) {
      const cleaned = part.trim().toLowerCase();
      if (cleaned) allowedHosts.add(cleaned);
    }
  };

  addHost(params.host);
  addHost(params.forwardedHost);

  if (params.appUrl) {
    try {
      const appHost = new URL(params.appUrl.trim()).host.toLowerCase();
      allowedHosts.add(appHost);
      if (appHost.startsWith('ais-dev-')) {
        allowedHosts.add(`ais-pre-${appHost.slice('ais-dev-'.length)}`);
      } else if (appHost.startsWith('ais-pre-')) {
        allowedHosts.add(`ais-dev-${appHost.slice('ais-pre-'.length)}`);
      }
    } catch {
      // ignore invalid APP_URL
    }
  }

  if (params.allowedOriginsEnv) {
    for (const item of params.allowedOriginsEnv.split(',')) {
      const trimmed = item.trim();
      if (!trimmed) continue;
      try {
        allowedHosts.add(new URL(trimmed).host.toLowerCase());
      } catch {
        addHost(trimmed);
      }
    }
  }

  if (allowedHosts.has(originHost)) {
    return true;
  }

  if (secFetchSite === 'same-origin') {
    return true;
  }

  return false;
}
