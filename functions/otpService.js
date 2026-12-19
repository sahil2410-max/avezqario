'use strict';

const crypto = require('node:crypto');

const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
const OTP_RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds
const OTP_MAX_ATTEMPTS = 5;
const RESET_TOKEN_TTL_MS = 10 * 60 * 1000; // 10 minutes
const SESSION_TTL_SHORT_MS = 12 * 60 * 60 * 1000; // 12 hours
const SESSION_TTL_REMEMBER_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const ADMIN_COOKIE_NAME = 'avezqario_admin_session';
const DEFAULT_ALLOWED_ADMIN = 'shiventerprise.business@gmail.com';

function generateSecretHex() {
  return crypto.randomBytes(32).toString('hex');
}

function getAdminAllowlist(rawAllowlist) {
  const source =
    typeof rawAllowlist === 'string' && rawAllowlist.trim()
      ? rawAllowlist.trim()
      : DEFAULT_ALLOWED_ADMIN;
  const parsed = source
    .split(',')
    .map((e) => e.trim().replace(/^["']|["']$/g, '').trim().toLowerCase())
    .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
  return parsed.length > 0 ? parsed : [DEFAULT_ALLOWED_ADMIN];
}

function isAuthorizedAdminEmail(email, rawAllowlist) {
  if (typeof email !== 'string') return false;
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  return getAdminAllowlist(rawAllowlist).includes(normalized);
}

function validateSecret(secret) {
  if (typeof secret !== 'string' || secret.trim().length < 32) {
    throw new Error('OTP_SECRET is missing or invalid.');
  }
  return secret.trim();
}

function generateSixDigitOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

function hashOtp({ otp, challengeId, email, purpose, secret }) {
  const validSecret = validateSecret(secret);
  return crypto
    .createHmac('sha256', validSecret)
    .update(`${purpose}|${challengeId}|${String(email).trim().toLowerCase()}|${String(otp).trim()}`)
    .digest('hex');
}

function constantTimeEqualStr(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyHashedOtp({ otp, challengeId, email, purpose, expectedHash, secret }) {
  if (!/^[0-9]{6}$/.test(String(otp || '').trim())) {
    return false;
  }
  const candidate = hashOtp({ otp, challengeId, email, purpose, secret });
  return constantTimeEqualStr(candidate, expectedHash);
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyPasswordHash(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derived, expectedBuf);
}

function validatePasswordStrength(password) {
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

function signSessionToken(payload, secret) {
  const validSecret = validateSecret(secret);
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', validSecret).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifySessionToken(token, expectedSessionVersion, secret, now = Date.now(), allowlist) {
  if (!token || typeof token !== 'string') return null;
  let validSecret;
  try {
    validSecret = validateSecret(secret);
  } catch {
    return null;
  }
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', validSecret).update(body).digest('base64url');
  if (!constantTimeEqualStr(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed.email !== 'string') return null;
    if (!isAuthorizedAdminEmail(parsed.email, allowlist)) return null;
    if (parsed.v !== expectedSessionVersion) return null;
    if (typeof parsed.exp !== 'number' || now >= parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function hashResetToken(resetToken, secret) {
  const validSecret = validateSecret(secret);
  return crypto.createHmac('sha256', validSecret).update(`reset:${resetToken}`).digest('hex');
}

function buildOtpEmailContent({ purpose, otp }) {
  const isReset = purpose === 'reset';
  const subject = isReset
    ? 'AVEZQARIO Admin Password Reset Code'
    : 'AVEZQARIO Admin Login Verification Code';
  const heading = isReset ? 'Admin Password Reset Verification' : 'Admin Login Verification';
  const intro = isReset
    ? 'Use the single-use 6-digit security code below to reset your AVEZQARIO administrator password.'
    : 'Use the single-use 6-digit security code below to complete your sign-in to the AVEZQARIO Admin Studio.';

  const html = `
  <!doctype html>
  <html>
    <body style="margin:0;padding:32px 16px;background:#F4F1EA;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111111;">
      <div style="max-width:520px;margin:0 auto;background:#FFFFFF;border:1px solid #DDD7CB;">
        <div style="background:#111111;color:#F4F1EA;padding:24px 28px;text-align:center;">
          <p style="margin:0;font-size:18px;font-weight:700;letter-spacing:0.22em;">AVEZQARIO</p>
          <p style="margin:6px 0 0;font-size:11px;letter-spacing:0.16em;color:#B5A58D;">SECURITY VERIFICATION</p>
        </div>
        <div style="padding:32px 28px;">
          <h1 style="margin:0 0 12px;font-size:20px;color:#111111;">${heading}</h1>
          <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#555555;">${intro}</p>
          <div style="background:#F4F1EA;border:1px solid #DDD7CB;padding:20px;text-align:center;margin-bottom:24px;">
            <p style="margin:0 0 6px;font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#666666;">Verification Code</p>
            <p style="margin:0;font-family:monospace;font-size:32px;font-weight:700;letter-spacing:0.24em;color:#111111;">${otp}</p>
          </div>
          <p style="margin:0;font-size:12px;line-height:1.6;color:#666666;">
            This code expires in <strong>5 minutes</strong> and can only be used once. If you did not initiate this request, ignore this email.
          </p>
        </div>
      </div>
    </body>
  </html>`;

  const text = `AVEZQARIO - ${heading}\n\nYour verification code is: ${otp}\n\nThis code expires in 5 minutes and can only be used once.`;
  return { subject, html, text };
}

async function sendEmailViaResend({ apiKey, from, to, subject, html, text }) {
  if (!apiKey || !from) {
    return {
      ok: false,
      notConfigured: true,
      error: 'Resend email configuration (RESEND_API_KEY and EMAIL_FROM) is missing.',
    };
  }
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: from.trim(),
        to: [to],
        subject,
        html,
        text,
      }),
    });
    if (!res.ok) {
      return { ok: false, error: 'Resend rejected the email delivery request.' };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Unable to reach Resend email service.' };
  }
}

module.exports = {
  ADMIN_COOKIE_NAME,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_MS,
  OTP_TTL_MS,
  RESET_TOKEN_TTL_MS,
  SESSION_TTL_REMEMBER_MS,
  SESSION_TTL_SHORT_MS,
  buildOtpEmailContent,
  constantTimeEqualStr,
  generateSecretHex,
  generateSixDigitOtp,
  getAdminAllowlist,
  hashOtp,
  hashPassword,
  hashResetToken,
  isAuthorizedAdminEmail,
  sendEmailViaResend,
  signSessionToken,
  validatePasswordStrength,
  validateSecret,
  verifyHashedOtp,
  verifyPasswordHash,
  verifySessionToken,
};
