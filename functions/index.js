'use strict';

const crypto = require('node:crypto');
const { onRequest } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');
const { initializeApp, getApps, getApp } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const {
  ADMIN_COOKIE_NAME,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_MS,
  OTP_TTL_MS,
  RESET_TOKEN_TTL_MS,
  SESSION_TTL_REMEMBER_MS,
  SESSION_TTL_SHORT_MS,
  buildOtpEmailContent,
  generateSixDigitOtp,
  hashOtp,
  hashPassword,
  hashResetToken,
  isAuthorizedAdminEmail,
  sendEmailViaResend,
  signSessionToken,
  validatePasswordStrength,
  verifyHashedOtp,
  verifyPasswordHash,
  verifySessionToken,
} = require('./otpService');
const {
  ALLOWED_CURRENCIES,
  FALLBACK_FX_RATES,
  buildQuoteBreakdown,
  normalizeCountryCode,
  verifyRazorpayHmac,
} = require('./globalService');

const OTP_SECRET = defineSecret('OTP_SECRET');
const RESEND_API_KEY = defineSecret('RESEND_API_KEY');
const RAZORPAY_KEY_ID = defineSecret('RAZORPAY_KEY_ID');
const RAZORPAY_KEY_SECRET = defineSecret('RAZORPAY_KEY_SECRET');
const SHIPROCKET_EMAIL = defineSecret('SHIPROCKET_EMAIL');
const SHIPROCKET_PASSWORD = defineSecret('SHIPROCKET_PASSWORD');
const FIRESTORE_DATABASE_ID = 'ai-studio-2bc65bb0-ae32-4907-8842-1bcebfef980f';

const app = getApps().length ? getApp() : initializeApp();
const db = getFirestore(app, FIRESTORE_DATABASE_ID);

const AUTH_META_DOC = 'adminSecurity/config';
const CHALLENGES_COL = 'adminOtpChallenges';
const RESET_COL = 'adminResetTokens';
const REVOKED_COL = 'adminRevokedSessions';
const LOGIN_ATTEMPTS_COL = 'adminLoginAttempts';
const LOGIN_MAX_FAILURES = 5;
const LOGIN_LOCKOUT_MS = 15 * 60 * 1000;
const FX_CACHE_DOC = 'fxRatesCache/latest';

function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader) return out;
  for (const part of String(cookieHeader).split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function isHttpsRequest(req) {
  const proto = String(req?.headers?.['x-forwarded-proto'] || '').split(',')[0].trim();
  return proto === 'https' || Boolean(req?.secure);
}

function setSessionCookie(req, res, token, maxAgeSeconds) {
  const https = isHttpsRequest(req);
  const parts = [
    `${ADMIN_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${maxAgeSeconds}`,
    'HttpOnly',
    https ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (https) parts.push('Secure', 'Partitioned');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req, res) {
  const https = isHttpsRequest(req);
  const parts = [
    `${ADMIN_COOKIE_NAME}=`,
    'Path=/',
    'Max-Age=0',
    'HttpOnly',
    https ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (https) parts.push('Secure', 'Partitioned');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function requirePost(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' });
    return false;
  }
  const secFetchSite = String(req.headers['sec-fetch-site'] || '').trim().toLowerCase();
  if (secFetchSite === 'cross-site') {
    res.status(403).json({ error: 'Cross-origin request blocked.' });
    return false;
  }
  return true;
}

function getSecretValue() {
  const val = OTP_SECRET.value();
  if (!val || val.trim().length < 32) {
    throw new Error('OTP_SECRET is not configured in Firebase Secret Manager.');
  }
  return val.trim();
}

exports.adminLogin = onRequest(
  { secrets: [OTP_SECRET, RESEND_API_KEY] },
  async (req, res) => {
    if (!requirePost(req, res)) return;
    try {
      const secret = getSecretValue();
      const resendKey = RESEND_API_KEY.value();
      const emailFrom = process.env.EMAIL_FROM;
      const email = String(req.body?.email || '').trim().toLowerCase();
      const password = String(req.body?.password || '');
      const rememberMe = Boolean(req.body?.rememberMe);

      if (!email || !password) {
        res.status(400).json({ error: 'Administrator email and password are required.' });
        return;
      }

      const ip = String(req.headers['x-forwarded-for'] || req.ip || 'unknown').split(',')[0].trim();
      const attemptKey = crypto.createHash('sha256').update(`${ip}:${email}`).digest('hex').slice(0, 40);
      const attemptRef = db.collection(LOGIN_ATTEMPTS_COL).doc(attemptKey);
      const attemptSnap = await attemptRef.get();
      const attemptData = attemptSnap.exists ? attemptSnap.data() : null;
      const nowMs = Date.now();
      if (attemptData && attemptData.lockedUntil > nowMs) {
        const waitSec = Math.ceil((attemptData.lockedUntil - nowMs) / 1000);
        res.status(429).json({ error: `Too many failed login attempts. Try again in ${waitSec}s.` });
        return;
      }

      const configSnap = await db.doc(AUTH_META_DOC).get();
      const config = configSnap.exists ? configSnap.data() : null;
      const emailAllowed = isAuthorizedAdminEmail(email, process.env.ADMIN_EMAIL);
      const passOk = config?.passwordHash
        ? verifyPasswordHash(password, config.passwordHash)
        : false;

      if (!emailAllowed || !passOk) {
        const stale = !attemptData || attemptData.lockedUntil > 0 || nowMs - (attemptData.lastFailureAt || 0) > LOGIN_LOCKOUT_MS;
        const failures = (stale ? 0 : Number(attemptData.failures || 0)) + 1;
        await attemptRef.set({
          failures,
          lockedUntil: failures >= LOGIN_MAX_FAILURES ? nowMs + LOGIN_LOCKOUT_MS : 0,
          lastFailureAt: nowMs,
        });
        res.status(401).json({ error: 'Invalid administrator credentials or unauthorized email.' });
        return;
      }
      if (attemptSnap.exists) {
        await attemptRef.delete().catch(() => {});
      }

      const otp = generateSixDigitOtp();
      const challengeId = `otp_${crypto.randomBytes(16).toString('hex')}`;
      const now = Date.now();
      const otpHash = hashOtp({ otp, challengeId, email, purpose: 'login', secret });

      await db.collection(CHALLENGES_COL).doc(challengeId).set({
        email,
        purpose: 'login',
        rememberMe,
        otpHash,
        createdAt: now,
        expiresAt: now + OTP_TTL_MS,
        lastSentAt: now,
        attempts: 0,
        used: false,
      });

      const emailPayload = buildOtpEmailContent({ purpose: 'login', otp });
      const sent = await sendEmailViaResend({
        apiKey: resendKey,
        from: emailFrom,
        to: email,
        subject: emailPayload.subject,
        html: emailPayload.html,
        text: emailPayload.text,
      });

      if (!sent.ok) {
        await db.collection(CHALLENGES_COL).doc(challengeId).delete();
        res.status(sent.notConfigured ? 503 : 502).json({ error: sent.error });
        return;
      }

      res.json({
        otpRequired: true,
        challengeId,
        expiresInSeconds: 300,
        resendCooldownSeconds: 60,
      });
    } catch (err) {
      res.status(503).json({
        error: err instanceof Error ? err.message : 'Admin login configuration error.',
      });
    }
  },
);

exports.verifyAdminOtp = onRequest({ secrets: [OTP_SECRET] }, async (req, res) => {
  if (!requirePost(req, res)) return;
  try {
    const secret = getSecretValue();
    const challengeId = String(req.body?.challengeId || '').trim();
    const otp = String(req.body?.otp || '').trim();
    if (!challengeId || !otp) {
      res.status(400).json({ error: 'Verification challenge and 6-digit OTP are required.' });
      return;
    }

    const ref = db.collection(CHALLENGES_COL).doc(challengeId);
    const result = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) {
        return { ok: false, status: 401, error: 'Invalid or expired verification session.' };
      }
      const ch = snap.data();
      const now = Date.now();
      if (ch.purpose !== 'login' || ch.used) {
        return { ok: false, status: 401, error: 'Verification code is invalid or already used.' };
      }
      if (now > ch.expiresAt) {
        tx.delete(ref);
        return { ok: false, status: 401, error: 'Verification code expired.' };
      }
      if (ch.attempts >= OTP_MAX_ATTEMPTS) {
        tx.delete(ref);
        return { ok: false, status: 401, error: 'Maximum OTP attempts exceeded.' };
      }

      const match = verifyHashedOtp({
        otp,
        challengeId,
        email: ch.email,
        purpose: 'login',
        expectedHash: ch.otpHash,
        secret,
      });
      if (!match) {
        const nextAttempts = ch.attempts + 1;
        if (nextAttempts >= OTP_MAX_ATTEMPTS) {
          tx.delete(ref);
          return { ok: false, status: 401, error: 'Maximum OTP attempts exceeded. Code invalidated.' };
        }
        tx.update(ref, { attempts: nextAttempts });
        return {
          ok: false,
          status: 401,
          error: `Incorrect verification code. ${OTP_MAX_ATTEMPTS - nextAttempts} attempt(s) remaining.`,
        };
      }

      tx.delete(ref);
      return { ok: true, email: ch.email, rememberMe: Boolean(ch.rememberMe) };
    });

    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    const cfgSnap = await db.doc(AUTH_META_DOC).get();
    const sessionVersion = cfgSnap.exists ? cfgSnap.data().sessionVersion || 1 : 1;
    const maxAgeMs = result.rememberMe ? SESSION_TTL_REMEMBER_MS : SESSION_TTL_SHORT_MS;
    const now = Date.now();
    const token = signSessionToken(
      {
        email: result.email,
        v: sessionVersion,
        iat: now,
        exp: now + maxAgeMs,
        rememberMe: result.rememberMe,
      },
      secret,
    );

    setSessionCookie(req, res, token, Math.floor(maxAgeMs / 1000));
    res.json({ authenticated: true, email: result.email, expiresAt: now + maxAgeMs });
  } catch (err) {
    res.status(503).json({
      error: err instanceof Error ? err.message : 'OTP verification configuration error.',
    });
  }
});

exports.resendAdminOtp = onRequest(
  { secrets: [OTP_SECRET, RESEND_API_KEY] },
  async (req, res) => {
    if (!requirePost(req, res)) return;
    try {
      const secret = getSecretValue();
      const resendKey = RESEND_API_KEY.value();
      const emailFrom = process.env.EMAIL_FROM;
      const challengeId = String(req.body?.challengeId || '').trim();
      if (!challengeId) {
        res.status(400).json({ error: 'Challenge ID required.' });
        return;
      }
      if (challengeId.startsWith('otp_decoy_')) {
        res.json({ sent: true, resendCooldownSeconds: 60 });
        return;
      }

      const ref = db.collection(CHALLENGES_COL).doc(challengeId);
      const snap = await ref.get();
      if (!snap.exists || snap.data().used) {
        res.status(400).json({ error: 'Verification session expired.' });
        return;
      }
      const ch = snap.data();
      const now = Date.now();
      const elapsed = now - ch.lastSentAt;
      if (elapsed < OTP_RESEND_COOLDOWN_MS) {
        const rem = Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsed) / 1000);
        res.status(429).json({
          error: `Please wait ${rem}s before requesting a new code.`,
          cooldownRemainingSec: rem,
        });
        return;
      }

      const otp = generateSixDigitOtp();
      const otpHash = hashOtp({ otp, challengeId, email: ch.email, purpose: ch.purpose, secret });
      const emailPayload = buildOtpEmailContent({ purpose: ch.purpose, otp });
      const sent = await sendEmailViaResend({
        apiKey: resendKey,
        from: emailFrom,
        to: ch.email,
        subject: emailPayload.subject,
        html: emailPayload.html,
        text: emailPayload.text,
      });
      if (!sent.ok) {
        res.status(sent.notConfigured ? 503 : 502).json({ error: sent.error });
        return;
      }

      await ref.update({
        otpHash,
        expiresAt: now + OTP_TTL_MS,
        lastSentAt: now,
        attempts: 0,
      });
      res.json({ sent: true, resendCooldownSeconds: 60 });
    } catch (err) {
      res.status(503).json({
        error: err instanceof Error ? err.message : 'Resend OTP configuration error.',
      });
    }
  },
);

exports.forgotAdminPassword = onRequest(
  { secrets: [OTP_SECRET, RESEND_API_KEY] },
  async (req, res) => {
    if (!requirePost(req, res)) return;
    try {
      const secret = getSecretValue();
      const resendKey = RESEND_API_KEY.value();
      const emailFrom = process.env.EMAIL_FROM;
      const email = String(req.body?.email || '').trim().toLowerCase();
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Valid email address required.' });
        return;
      }

      if (!resendKey || !emailFrom) {
        res.status(503).json({ error: 'Resend email credentials are not configured.' });
        return;
      }

      if (!isAuthorizedAdminEmail(email, process.env.ADMIN_EMAIL)) {
        res.json({
          otpRequired: true,
          challengeId: `otp_decoy_${crypto.randomBytes(12).toString('hex')}`,
          message: 'If this email is an authorized administrator account, a reset code has been sent.',
        });
        return;
      }

      const otp = generateSixDigitOtp();
      const challengeId = `otp_${crypto.randomBytes(16).toString('hex')}`;
      const now = Date.now();
      const otpHash = hashOtp({ otp, challengeId, email, purpose: 'reset', secret });

      await db.collection(CHALLENGES_COL).doc(challengeId).set({
        email,
        purpose: 'reset',
        rememberMe: false,
        otpHash,
        createdAt: now,
        expiresAt: now + OTP_TTL_MS,
        lastSentAt: now,
        attempts: 0,
        used: false,
      });

      const emailPayload = buildOtpEmailContent({ purpose: 'reset', otp });
      const sent = await sendEmailViaResend({
        apiKey: resendKey,
        from: emailFrom,
        to: email,
        subject: emailPayload.subject,
        html: emailPayload.html,
        text: emailPayload.text,
      });

      if (!sent.ok) {
        await db.collection(CHALLENGES_COL).doc(challengeId).delete();
        res.status(sent.notConfigured ? 503 : 502).json({ error: sent.error });
        return;
      }

      res.json({
        otpRequired: true,
        challengeId,
        resendCooldownSeconds: 60,
        message: 'If this email is an authorized administrator account, a reset code has been sent.',
      });
    } catch (err) {
      res.status(503).json({
        error: err instanceof Error ? err.message : 'Forgot password configuration error.',
      });
    }
  },
);

exports.verifyResetOtp = onRequest({ secrets: [OTP_SECRET] }, async (req, res) => {
  if (!requirePost(req, res)) return;
  try {
    const secret = getSecretValue();
    const challengeId = String(req.body?.challengeId || '').trim();
    const otp = String(req.body?.otp || '').trim();
    const ref = db.collection(CHALLENGES_COL).doc(challengeId);

    const outcome = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return { ok: false, status: 401, error: 'Invalid or expired code.' };
      const ch = snap.data();
      const now = Date.now();
      if (ch.purpose !== 'reset' || ch.used || now > ch.expiresAt) {
        tx.delete(ref);
        return { ok: false, status: 401, error: 'Reset verification code expired.' };
      }
      if (ch.attempts >= OTP_MAX_ATTEMPTS) {
        tx.delete(ref);
        return { ok: false, status: 401, error: 'Maximum OTP attempts exceeded.' };
      }
      const match = verifyHashedOtp({
        otp,
        challengeId,
        email: ch.email,
        purpose: 'reset',
        expectedHash: ch.otpHash,
        secret,
      });
      if (!match) {
        const nextAttempts = ch.attempts + 1;
        if (nextAttempts >= OTP_MAX_ATTEMPTS) tx.delete(ref);
        else tx.update(ref, { attempts: nextAttempts });
        return { ok: false, status: 401, error: 'Incorrect reset verification code.' };
      }
      tx.delete(ref);
      return { ok: true, email: ch.email };
    });

    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }

    const rawResetToken = `rst_${crypto.randomBytes(24).toString('hex')}`;
    const tokenHash = hashResetToken(rawResetToken, secret);
    await db.collection(RESET_COL).doc(tokenHash).set({
      email: outcome.email,
      expiresAt: Date.now() + RESET_TOKEN_TTL_MS,
      used: false,
    });

    res.json({ verified: true, resetToken: rawResetToken });
  } catch (err) {
    res.status(503).json({ error: err instanceof Error ? err.message : 'Reset verification error.' });
  }
});

exports.resetAdminPassword = onRequest({ secrets: [OTP_SECRET] }, async (req, res) => {
  if (!requirePost(req, res)) return;
  try {
    const secret = getSecretValue();
    const resetToken = String(req.body?.resetToken || '').trim();
    const newPassword = String(req.body?.newPassword || '');
    const confirmPassword = String(req.body?.confirmPassword || '');

    if (!resetToken) {
      res.status(400).json({ error: 'Verified reset token required.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      res.status(400).json({ error: 'Passwords do not match.' });
      return;
    }
    const strengthErr = validatePasswordStrength(newPassword);
    if (strengthErr) {
      res.status(400).json({ error: strengthErr });
      return;
    }

    const tokenHash = hashResetToken(resetToken, secret);
    const tokenRef = db.collection(RESET_COL).doc(tokenHash);
    const tokenSnap = await tokenRef.get();
    if (!tokenSnap.exists || tokenSnap.data().used || Date.now() > tokenSnap.data().expiresAt) {
      await tokenRef.delete().catch(() => {});
      res.status(401).json({ error: 'Password reset token is invalid or expired.' });
      return;
    }

    const email = tokenSnap.data().email;
    const passwordHash = hashPassword(newPassword);

    // Update password and increment sessionVersion to invalidate ALL existing sessions
    await db.doc(AUTH_META_DOC).set(
      {
        passwordHash,
        sessionVersion: FieldValue.increment(1),
        updatedAt: new Date().toISOString(),
      },
      { merge: true },
    );

    // Invalidate all reset tokens and pending OTP challenges for this admin email
    const [oldTokens, oldChallenges] = await Promise.all([
      db.collection(RESET_COL).where('email', '==', email).get(),
      db.collection(CHALLENGES_COL).where('email', '==', email).get(),
    ]);
    const batch = db.batch();
    oldTokens.forEach((doc) => batch.delete(doc.ref));
    oldChallenges.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();

    clearSessionCookie(req, res);
    res.json({
      reset: true,
      message: 'Password updated and all previous OTPs and sessions invalidated.',
    });
  } catch (err) {
    res.status(503).json({ error: err instanceof Error ? err.message : 'Password reset failed.' });
  }
});

exports.verifyAdminSession = onRequest({ secrets: [OTP_SECRET] }, async (req, res) => {
  try {
    const secret = getSecretValue();
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[ADMIN_COOKIE_NAME] || '';
    const tokenId = token ? crypto.createHash('sha256').update(token).digest('hex') : '';

    if (tokenId) {
      const revokedSnap = await db.collection(REVOKED_COL).doc(tokenId).get();
      if (revokedSnap.exists) {
        res.status(401).json({ authenticated: false });
        return;
      }
    }

    const cfgSnap = await db.doc(AUTH_META_DOC).get();
    const sessionVersion = cfgSnap.exists ? cfgSnap.data().sessionVersion || 1 : 1;
    const decoded = verifySessionToken(
      token,
      sessionVersion,
      secret,
      Date.now(),
      process.env.ADMIN_EMAIL,
    );
    if (!decoded) {
      res.status(401).json({ authenticated: false });
      return;
    }
    res.json({ authenticated: true, email: decoded.email, expiresAt: decoded.exp });
  } catch (err) {
    res.status(503).json({
      authenticated: false,
      error: err instanceof Error ? err.message : 'Session check failed.',
    });
  }
});

exports.adminLogout = onRequest({ secrets: [OTP_SECRET] }, async (req, res) => {
  if (!requirePost(req, res)) return;
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[ADMIN_COOKIE_NAME] || '';
  if (token) {
    const tokenId = crypto.createHash('sha256').update(token).digest('hex');
    await db.collection(REVOKED_COL).doc(tokenId).set({ revokedAt: Date.now() });
  }
  clearSessionCookie(req, res);
  res.json({ ok: true, authenticated: false });
});

// ================= GLOBAL SELLING & MULTI-CURRENCY CLOUD FUNCTIONS =================

async function getAuthoritativeRates(force = false) {
  const now = Date.now();
  const cacheSnap = await db.doc(FX_CACHE_DOC).get();
  if (!force && cacheSnap.exists) {
    const cached = cacheSnap.data();
    if (cached && now - Number(cached.fetchedAtMs || 0) < 60 * 60 * 1000 && cached.rates) {
      return { rates: cached.rates, source: 'cached', lastSyncedAt: cached.lastSyncedAt };
    }
  }
  try {
    const apiRes = await fetch('https://open.er-api.com/v6/latest/INR', { signal: AbortSignal.timeout(6000) });
    const data = await apiRes.json();
    const nowIso = new Date().toISOString();
    const rates = {};
    for (const cur of ALLOWED_CURRENCIES) {
      rates[cur] = {
        currency: cur,
        baseRateFromInr: cur === 'INR' ? 1 : Number(data?.rates?.[cur]) || FALLBACK_FX_RATES[cur],
        manualOverrideRate: null,
        source: cur === 'INR' ? 'base' : 'live_api',
        lastSyncedAt: nowIso,
      };
    }
    await db.doc(FX_CACHE_DOC).set({ rates, fetchedAtMs: now, lastSyncedAt: nowIso });
    return { rates, source: 'live_api', lastSyncedAt: nowIso };
  } catch {
    const nowIso = new Date().toISOString();
    const fallback = {};
    for (const cur of ALLOWED_CURRENCIES) {
      fallback[cur] = {
        currency: cur,
        baseRateFromInr: FALLBACK_FX_RATES[cur],
        manualOverrideRate: null,
        source: cur === 'INR' ? 'base' : 'fallback',
        lastSyncedAt: nowIso,
      };
    }
    return { rates: fallback, source: 'fallback', lastSyncedAt: nowIso };
  }
}

exports.getFxRates = onRequest(async (req, res) => {
  const force = req.query.force === '1' || req.query.force === 'true';
  const result = await getAuthoritativeRates(force);
  res.json(result);
});

exports.detectVisitorCountry = onRequest(async (req, res) => {
  const cfgSnap = await db.doc('globalSellingConfig/main').get();
  const cfg = cfgSnap.exists ? cfgSnap.data() : {};
  const headerKeys = ['cf-ipcountry', 'x-appengine-country', 'x-country-code', 'x-geo-country'];
  let rawCode = null;
  for (const key of headerKeys) {
    const v = req.headers[key];
    const str = Array.isArray(v) ? v[0] : v;
    if (typeof str === 'string' && /^[A-Za-z]{2}$/.test(str.trim())) {
      rawCode = str.trim().toUpperCase();
      break;
    }
  }
  const normalized = normalizeCountryCode(rawCode);
  const intlEnabled = cfg?.internationalEnabled !== false;
  const marketEnabled = cfg?.markets?.[normalized]?.enabled !== false;
  const defaultCountry = normalizeCountryCode(cfg?.defaultCountry || 'IN');
  const activeCountry =
    cfg?.autoDetectCountry === false || !intlEnabled || !marketEnabled ? defaultCountry : normalized;
  res.json({
    countryCode: activeCountry,
    detectedRawCountry: rawCode,
    autoDetectEnabled: cfg?.autoDetectCountry !== false,
  });
});

exports.calculateGlobalQuote = onRequest(async (req, res) => {
  if (!requirePost(req, res)) return;
  try {
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    const countryCode = normalizeCountryCode(req.body?.countryCode);
    const [cfgSnap, prodSnap, fx] = await Promise.all([
      db.doc('globalSellingConfig/main').get(),
      db.collection('products').get(),
      getAuthoritativeRates(false),
    ]);
    const config = cfgSnap.exists ? { ...cfgSnap.data(), rates: { ...fx.rates, ...(cfgSnap.data().rates || {}) } } : { rates: fx.rates };
    const productsById = new Map();
    prodSnap.forEach((doc) => productsById.set(doc.id, doc.data()));
    const breakdown = buildQuoteBreakdown({ items, productsById, countryCode, config });
    res.json(breakdown);
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to compute global quote.',
      code: err && err.code ? err.code : 'QUOTE_ERROR',
    });
  }
});

exports.createPaymentOrder = onRequest(
  { secrets: [RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET] },
  async (req, res) => {
    if (!requirePost(req, res)) return;
    const keyId = String(RAZORPAY_KEY_ID.value() || '').trim();
    const keySecret = String(RAZORPAY_KEY_SECRET.value() || '').trim();
    if (!keyId || !keySecret) {
      res.status(503).json({ error: 'Razorpay credentials are not configured in Secret Manager.' });
      return;
    }

    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    const countryCode = normalizeCountryCode(req.body?.countryCode);
    const receipt = String(req.body?.receipt || `avz_${Date.now()}`).slice(0, 40);
    const settlementCurrency =
      typeof req.body?.settlementCurrency === 'string' &&
      req.body.settlementCurrency.trim().toUpperCase() === 'INR'
        ? 'INR'
        : null;
    const intlApproved = String(process.env.RAZORPAY_INTERNATIONAL_APPROVED || '').toLowerCase() === 'true';

    const [cfgSnap, prodSnap, fx] = await Promise.all([
      db.doc('globalSellingConfig/main').get(),
      db.collection('products').get(),
      getAuthoritativeRates(false),
    ]);
    const config = cfgSnap.exists ? { ...cfgSnap.data(), rates: { ...fx.rates, ...(cfgSnap.data().rates || {}) } } : { rates: fx.rates };
    const productsById = new Map();
    prodSnap.forEach((doc) => productsById.set(doc.id, doc.data()));

    let breakdown;
    try {
      breakdown = buildQuoteBreakdown({ items, productsById, countryCode, config });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to compute authoritative order amount.',
        code: err && err.code ? err.code : 'QUOTE_ERROR',
      });
      return;
    }

    const chargeCurrency = settlementCurrency === 'INR' ? 'INR' : breakdown.currency;
    const chargeTotal = chargeCurrency === 'INR' ? breakdown.inrTotalAmount : breakdown.totalAmount;

    if (req.body?.clientExpectedTotal !== undefined && req.body?.clientExpectedTotal !== null) {
      const clientExpectedTotal = Number(req.body.clientExpectedTotal);
      const clientExpectedCurrency = String(req.body?.clientExpectedCurrency || chargeCurrency).toUpperCase();
      const tolerance = chargeCurrency === 'INR' ? 1 : 0.02;
      if (
        clientExpectedCurrency !== chargeCurrency ||
        !Number.isFinite(clientExpectedTotal) ||
        Math.abs(clientExpectedTotal - chargeTotal) > tolerance
      ) {
        res.status(409).json({
          error: 'Calculated order price mismatch detected. Please refresh checkout.',
          code: 'PRICE_MISMATCH',
        });
        return;
      }
    }

    if (chargeCurrency !== 'INR' && !intlApproved) {
      res.status(503).json({
        error: 'International Razorpay payments remain disabled until merchant approval is confirmed.',
        code: 'INTERNATIONAL_PAYMENT_DISABLED',
      });
      return;
    }

    const amountMinor = Math.round(chargeTotal * 100);
    const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const orderRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: { Authorization: `Basic ${authHeader}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: amountMinor, currency: chargeCurrency, receipt }),
    });
    if (!orderRes.ok) {
      const txt = await orderRes.text();
      res.status(502).json({ error: 'Razorpay order creation failed.', detail: txt.slice(0, 200) });
      return;
    }
    const rzpOrder = await orderRes.json();
    await db.collection('paymentIntents').doc(rzpOrder.id).set({
      expectedAmountMinor: amountMinor,
      expectedCurrency: chargeCurrency,
      inrTotalAmount: breakdown.inrTotalAmount,
      countryCode: breakdown.countryCode,
      createdAt: Date.now(),
    });
    res.json({
      keyId,
      razorpayOrderId: rzpOrder.id,
      amount: rzpOrder.amount,
      currency: rzpOrder.currency,
      chargeCurrency,
      chargeTotal,
      receipt: rzpOrder.receipt,
      breakdown,
    });
  },
);

exports.verifyPayment = onRequest(
  { secrets: [RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET] },
  async (req, res) => {
    if (!requirePost(req, res)) return;
    const keyId = String(RAZORPAY_KEY_ID.value() || '').trim();
    const keySecret = String(RAZORPAY_KEY_SECRET.value() || '').trim();
    const orderId = String(req.body?.razorpay_order_id || '').trim();
    const paymentId = String(req.body?.razorpay_payment_id || '').trim();
    const signature = String(req.body?.razorpay_signature || '').trim();

    if (!verifyRazorpayHmac({ orderId, paymentId, signature, secret: keySecret })) {
      res.status(400).json({ verified: false, error: 'Signature verification failed.' });
      return;
    }

    const intentSnap = await db.collection('paymentIntents').doc(orderId).get();
    const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const payRes = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
      headers: { Authorization: `Basic ${authHeader}` },
    });
    if (!payRes.ok) {
      res.status(502).json({ verified: false, error: 'Unable to confirm payment with Razorpay.' });
      return;
    }
    const payment = await payRes.json();
    if (intentSnap.exists) {
      const intent = intentSnap.data();
      if (payment.amount !== intent.expectedAmountMinor || String(payment.currency).toUpperCase() !== intent.expectedCurrency) {
        res.status(400).json({ verified: false, error: 'Payment amount or currency mismatch.' });
        return;
      }
    }
    res.json({
      verified: true,
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      amount: payment.amount / 100,
      currency: String(payment.currency).toUpperCase(),
      paymentStatus: payment.status,
    });
  },
);

exports.shiprocketTrack = onRequest(
  { secrets: [SHIPROCKET_EMAIL, SHIPROCKET_PASSWORD] },
  async (req, res) => {
    const email = String(SHIPROCKET_EMAIL.value() || '').trim();
    const password = String(SHIPROCKET_PASSWORD.value() || '').trim();
    const awb = String(req.query.awb || '').trim();
    if (!email || !password) {
      res.status(503).json({ configured: false, error: 'Shiprocket credentials are not configured.' });
      return;
    }
    if (!awb) {
      res.status(400).json({ error: 'awb query parameter required.' });
      return;
    }
    const authRes = await fetch('https://apiv2.shiprocket.in/v1/external/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const authData = await authRes.json();
    const trackRes = await fetch(`https://apiv2.shiprocket.in/v1/external/courier/track/awb/${encodeURIComponent(awb)}`, {
      headers: { Authorization: `Bearer ${authData.token}` },
    });
    const trackData = await trackRes.json();
    res.json({ configured: true, trackData });
  },
);
