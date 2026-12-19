import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import multer from 'multer';
import nodemailer from 'nodemailer';
import { initializeApp, getApps, getApp, cert } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };
import {
  ADMIN_COOKIE_NAME,
  ADMIN_CSRF_HEADER_NAME,
  AdminAuthManager,
  getAdminAllowlist,
  isAllowedAdminCsrfRequest,
  isAuthorizedAdminEmail,
  parseCookies,
  validatePasswordStrength,
  type AdminSessionPayload,
} from './server/adminAuth';
import {
  CustomerOtpManager,
  buildCustomerOtpEmailContent,
  isValidCustomerEmail,
  validateCustomerSignupPassword,
} from './server/customerOtp';
import {
  formatGeminiError,
  isGeminiConfigured,
  runAdminCopilot,
  runSeoKeywordResearch,
  type AiCopilotStoreContext,
} from './server/aiAssistant';
import { validateAndNormalizeNavigationTree } from './src/utils/navigation';
import {
  normalizeProductCustomFaq,
  validateAndNormalizePdpFaqItems,
  validateAndNormalizePdpFaqStyle,
} from './src/utils/pdpFaq';
import {
  QuoteValidationError,
  buildAuthoritativeServerOrderQuote,
  detectCountryFromRequest,
  fetchLiveFxRates,
  formatServerCurrency,
  getRazorpayCapabilities,
  loadAuthoritativeCatalog,
  loadAuthoritativeGlobalConfig,
  recordPendingRazorpayOrder,
  verifyRazorpayAccountCapabilities,
  verifyRazorpaySignatureAndPayment,
} from './server/globalCommerce';
import {
  bookShiprocketInternationalOrder,
  getInternationalShippingQuotes,
  getShiprocketConfig,
  testShiprocketConnection,
  trackShiprocketAwb,
} from './server/shiprocket';
import { normalizeCountryCode } from './src/utils/globalSelling';
import type { CurrencyCode } from './src/types';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
const adminAuthManager = new AdminAuthManager();
const customerOtpManager = new CustomerOtpManager();

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// Initialize Firebase Admin.
// ID token verification works with projectId only; privileged Firestore writes & custom tokens
// require FIREBASE_SERVICE_ACCOUNT_JSON or GOOGLE_APPLICATION_CREDENTIALS.
let hasFirebaseAdminCredentials = false;
let adminDb: Firestore | null = null;
const initAdminApp = () => {
  if (getApps().length) return getApp();
  const rawSa = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (rawSa) {
    try {
      const parsed = JSON.parse(rawSa);
      hasFirebaseAdminCredentials = true;
      return initializeApp({
        credential: cert(parsed),
        projectId: firebaseConfig.projectId,
      });
    } catch (err) {
      console.error('Invalid FIREBASE_SERVICE_ACCOUNT_JSON; falling back to projectId-only mode:', err);
    }
  }
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim()) {
    hasFirebaseAdminCredentials = true;
  }
  return initializeApp({ projectId: firebaseConfig.projectId });
};
const adminApp = initAdminApp();
const adminAuth = getAuth(adminApp);
if (hasFirebaseAdminCredentials) {
  try {
    adminDb = getFirestore(adminApp, firebaseConfig.firestoreDatabaseId);
  } catch (err) {
    console.warn('Could not initialize Admin Firestore client:', err);
    adminDb = null;
  }
}

interface AuthRequest extends Request {
  user?: DecodedIdToken;
  adminSession?: AdminSessionPayload;
}

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/avif': '.avif',
};

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = MIME_TO_EXT[file.mimetype];
    if (!ext) {
      cb(new Error('Unsupported image format. Use JPEG, PNG, WebP, or AVIF.'), '');
      return;
    }
    const safeName = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`;
    cb(null, safeName);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (MIME_TO_EXT[file.mimetype]) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported image format. Use JPEG, PNG, WebP, or AVIF.'));
    }
  },
});

const REVIEW_UPLOADS_DIR = path.resolve(UPLOADS_DIR, 'reviews');
if (!fs.existsSync(REVIEW_UPLOADS_DIR)) {
  fs.mkdirSync(REVIEW_UPLOADS_DIR, { recursive: true });
}

const REVIEW_MEDIA_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/avif': '.avif',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
};

const reviewStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, REVIEW_UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = REVIEW_MEDIA_MIME_TO_EXT[file.mimetype];
    if (!ext) {
      cb(new Error('Unsupported file format. Use JPEG, PNG, WebP, AVIF, MP4, or WebM.'), '');
      return;
    }
    const safeName = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`;
    cb(null, safeName);
  },
});

const reviewMediaUpload = multer({
  storage: reviewStorage,
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (REVIEW_MEDIA_MIME_TO_EXT[file.mimetype]) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported file format. Use JPEG, PNG, WebP, AVIF, MP4, or WebM.'));
    }
  },
});

const reviewUploadBuckets = new Map<string, { count: number; resetAt: number }>();
let reviewUploadGlobalBucket = { count: 0, resetAt: Date.now() + 60 * 60 * 1000 };

function matchesFileMagicBytes(filePath: string, mimeType: string): boolean {
  try {
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(16);
    const bytesRead = fs.readSync(fd, buf, 0, 16, 0);
    fs.closeSync(fd);
    if (bytesRead < 4) return false;
    switch (mimeType) {
      case 'image/jpeg':
        return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
      case 'image/png':
        return (
          bytesRead >= 8 &&
          buf[0] === 0x89 &&
          buf[1] === 0x50 &&
          buf[2] === 0x4e &&
          buf[3] === 0x47 &&
          buf[4] === 0x0d &&
          buf[5] === 0x0a &&
          buf[6] === 0x1a &&
          buf[7] === 0x0a
        );
      case 'image/webp':
        return (
          bytesRead >= 12 &&
          buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
          buf.subarray(8, 12).toString('ascii') === 'WEBP'
        );
      case 'image/avif':
        return bytesRead >= 12 && buf.subarray(4, 8).toString('ascii') === 'ftyp';
      case 'video/mp4':
        return bytesRead >= 8 && buf.subarray(4, 8).toString('ascii') === 'ftyp';
      case 'video/webm':
        return buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
      default:
        return false;
    }
  } catch {
    return false;
  }
}

async function verifyCustomerOrderOwnership(params: {
  orderId: string;
  userId: string;
  customerEmail: string;
  bearerToken: string;
}): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const { orderId, userId, customerEmail, bearerToken } = params;
  if (!/^[a-zA-Z0-9_\-]{3,128}$/.test(orderId)) {
    return { ok: false, status: 400, error: 'Invalid order identifier.' };
  }
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseConfig.projectId)}/databases/${encodeURIComponent(firebaseConfig.firestoreDatabaseId)}/documents/orders/${encodeURIComponent(orderId)}`;
  try {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${bearerToken}` },
      signal: AbortSignal.timeout(6000),
    });
    if (res.status === 403 || res.status === 404) {
      return { ok: false, status: 403, error: 'Order not found or does not belong to your account.' };
    }
    if (!res.ok) {
      return { ok: false, status: 502, error: 'Unable to verify order ownership right now.' };
    }
    const doc = (await res.json()) as {
      fields?: {
        userId?: { stringValue?: string };
        customerEmail?: { stringValue?: string };
      };
    };
    const ownerId = doc.fields?.userId?.stringValue || '';
    const orderEmail = (doc.fields?.customerEmail?.stringValue || '').trim().toLowerCase();
    if (ownerId !== userId) {
      return { ok: false, status: 403, error: 'You are not authorized to send email for this order.' };
    }
    if (orderEmail && orderEmail !== customerEmail.trim().toLowerCase()) {
      return { ok: false, status: 400, error: 'Recipient email does not match order record.' };
    }
    return { ok: true };
  } catch {
    return { ok: false, status: 502, error: 'Unable to reach Firestore to verify order ownership.' };
  }
}

async function requireAuth(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Missing authentication token.' });
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email_verified) {
      res.status(403).json({ error: 'Please verify your email address before continuing.' });
      return;
    }
    req.user = decoded;
    next();
  } catch (error) {
    console.error('Token verification failed:', error);
    res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
  }
}

function getRequestClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function isHttpsRequest(req: Request): boolean {
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string' && proto.split(',')[0].trim() === 'https') {
    return true;
  }
  return Boolean(req.secure);
}

function formatAdminSessionCookie(req: Request, value: string, maxAgeSeconds: number): string {
  const encoded = encodeURIComponent(value);
  const https = isHttpsRequest(req);
  const parts = [
    `${ADMIN_COOKIE_NAME}=${encoded}`,
    'Path=/',
    `Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`,
    'HttpOnly',
    https ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (https) {
    parts.push('Secure', 'Partitioned');
  }
  return parts.join('; ');
}

function setAdminSessionCookie(req: Request, res: Response, token: string, maxAgeMs: number): void {
  res.append('Set-Cookie', formatAdminSessionCookie(req, token, Math.floor(maxAgeMs / 1000)));
}

function clearAdminSessionCookie(req: Request, res: Response): void {
  res.append('Set-Cookie', formatAdminSessionCookie(req, '', 0));
}

function verifyAdminCsrf(req: Request): boolean {
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
  const host = req.get('host');
  const forwardedHost =
    typeof req.headers['x-forwarded-host'] === 'string'
      ? req.headers['x-forwarded-host']
      : Array.isArray(req.headers['x-forwarded-host'])
        ? req.headers['x-forwarded-host'].join(',')
        : undefined;
  const secFetchSite =
    typeof req.headers['sec-fetch-site'] === 'string' ? req.headers['sec-fetch-site'] : undefined;
  const customHeader =
    typeof req.headers[ADMIN_CSRF_HEADER_NAME] === 'string'
      ? req.headers[ADMIN_CSRF_HEADER_NAME]
      : undefined;

  return isAllowedAdminCsrfRequest({
    origin,
    host,
    forwardedHost,
    secFetchSite,
    appUrl: process.env.APP_URL,
    allowedOriginsEnv: process.env.ALLOWED_ADMIN_ORIGINS,
    customHeader,
    requireCustomHeader: true,
    isProduction: process.env.NODE_ENV === 'production',
  });
}

function extractAdminCookieToken(req: Request): string {
  const cookies = parseCookies(req.headers.cookie);
  return cookies[ADMIN_COOKIE_NAME] || '';
}

function requireAdminSession(req: AuthRequest, res: Response, next: NextFunction): void {
  const token = extractAdminCookieToken(req);
  const session = adminAuthManager.verifySessionToken(token);
  if (!session) {
    const hasCustomerBearer = Boolean(req.headers.authorization?.startsWith('Bearer '));
    res.status(hasCustomerBearer ? 403 : 401).json({
      error: hasCustomerBearer
        ? 'Access denied. Verified administrator OTP session required.'
        : 'Administrator authentication required.',
    });
    return;
  }
  req.adminSession = session;
  next();
}

function getRazorpayCredentials() {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim() || '';
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() || '';
  return {
    keyId,
    keySecret,
    configured: Boolean(keyId && keySecret),
  };
}

function isSafeString(val: unknown, min = 1, max = 200): val is string {
  return typeof val === 'string' && val.trim().length >= min && val.trim().length <= max;
}

function getAllowedFrontendOrigins(): Set<string> {
  const allowed = new Set<string>();
  const addOrigin = (raw?: string) => {
    if (!raw) return;
    for (const part of raw.split(',')) {
      const trimmed = part.trim().replace(/\/+$/, '');
      if (!trimmed) continue;
      try {
        allowed.add(new URL(trimmed).origin);
      } catch {
        // ignore invalid origin entry
      }
    }
  };
  addOrigin(process.env.APP_URL);
  addOrigin(process.env.ALLOWED_FRONTEND_ORIGINS);
  addOrigin(process.env.ALLOWED_ADMIN_ORIGINS);
  if (process.env.NODE_ENV !== 'production') {
    allowed.add('http://localhost:3000');
    allowed.add('http://127.0.0.1:3000');
    allowed.add('http://localhost:5173');
  }
  return allowed;
}

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});
// Strict origin-allowlisted CORS for cross-origin Vercel frontend -> Render backend.
// Never uses wildcard "*" on authenticated endpoints.
app.use('/api', (req, res, next) => {
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  if (origin) {
    const allowed = getAllowedFrontendOrigins();
    if (allowed.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-Requested-With, X-Admin-Setup-Token',
      );
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    } else if (req.method === 'OPTIONS') {
      res.status(403).json({ error: 'Origin not allowed by CORS policy.' });
      return;
    }
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});
app.use(express.json({ limit: '1mb' }));

function getEmailProviderConfig() {
  const resendApiKey = process.env.RESEND_API_KEY?.trim() || '';
  const configuredFrom = process.env.EMAIL_FROM?.trim() || '';
  const allowlist = getAdminAllowlist();
  const primaryAdminEmail = allowlist[0] || 'shiventerprise.business@gmail.com';
  const adminNotificationEmail = process.env.ADMIN_NOTIFICATION_EMAIL?.trim() || primaryAdminEmail;

  const resendConfigured = Boolean(resendApiKey && configuredFrom);
  // Per configuration rule: do not use SMTP credentials if Resend is configured.
  const emailHost = resendConfigured ? '' : process.env.EMAIL_HOST?.trim() || '';
  const emailPort = resendConfigured ? 587 : Number(process.env.EMAIL_PORT?.trim() || '587') || 587;
  const emailUser = resendConfigured ? '' : process.env.EMAIL_USER?.trim() || '';
  const emailPassword = resendConfigured ? '' : process.env.EMAIL_PASSWORD?.trim() || '';
  const smtpConfigured = !resendConfigured && Boolean(emailHost && emailUser && emailPassword);

  const provider = resendConfigured ? ('resend' as const) : smtpConfigured ? ('smtp' as const) : ('none' as const);
  const emailFrom = configuredFrom || (smtpConfigured ? `AVEZQARIO <${emailUser}>` : '');

  return {
    provider,
    configured: provider !== 'none',
    emailHost,
    emailPort,
    emailUser,
    emailPassword,
    resendApiKey,
    emailFrom,
    adminNotificationEmail,
  };
}

async function sendTransactionalEmail(params: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<{ ok: true } | { ok: false; notConfigured?: boolean; error: string }> {
  const cfg = getEmailProviderConfig();
  if (!cfg.configured) {
    return {
      ok: false,
      notConfigured: true,
      error:
        'Email service is not configured. Add EMAIL_HOST, EMAIL_PORT, EMAIL_USER, and EMAIL_PASSWORD (or RESEND_API_KEY and EMAIL_FROM) in server environment variables.',
    };
  }

  if (cfg.provider === 'smtp') {
    try {
      const transporter = nodemailer.createTransport({
        host: cfg.emailHost,
        port: cfg.emailPort,
        secure: cfg.emailPort === 465,
        auth: {
          user: cfg.emailUser,
          pass: cfg.emailPassword,
        },
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
      });
      await transporter.sendMail({
        from: cfg.emailFrom,
        to: params.to,
        subject: params.subject,
        html: params.html,
        text: params.text,
      });
      return { ok: true };
    } catch (error) {
      console.error('SMTP email send failed:', error);
      return {
        ok: false,
        error: 'SMTP server failed to send email. Verify EMAIL_HOST, EMAIL_PORT, EMAIL_USER, and EMAIL_PASSWORD.',
      };
    }
  }

  try {
    const sendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: cfg.emailFrom,
        to: [params.to],
        subject: params.subject,
        html: params.html,
        text: params.text,
      }),
    });
    if (!sendRes.ok) {
      const errText = await sendRes.text();
      console.error('Resend email failed:', sendRes.status, errText);
      return {
        ok: false,
        error: 'Email provider rejected the message. Verify RESEND_API_KEY and EMAIL_FROM.',
      };
    }
    return { ok: true };
  } catch (error) {
    console.error('Resend request failed:', error);
    return { ok: false, error: 'Could not reach the email provider. Please try again.' };
  }
}

// Tracks order IDs already emailed during this server process to prevent accidental duplicates.
const emailedOrderIds = new Set<string>();

function escapeHtml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatInrServer(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `₹${safe.toLocaleString('en-IN')}`;
}

function buildOrderConfirmationHtml(order: {
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: {
    line1: string;
    line2?: string;
    city: string;
    state: string;
    pinCode: string;
    countryName?: string;
  };
  items: { productName: string; size: string; color: string; quantity: number; unitPrice: number }[];
  subtotal: number;
  discount?: number;
  shippingFee: number;
  tax?: number;
  dutyAmount?: number;
  dutyMode?: string;
  dutyDisclosureText?: string;
  totalAmount: number;
  currency?: CurrencyCode;
  inrTotalAmount?: number;
  exchangeRate?: number;
  paymentMethod: string;
  paymentStatus: string;
}): string {
  const cur: CurrencyCode = order.currency || 'INR';
  const fmt = (amt: number) => formatServerCurrency(amt, cur);
  const rows = order.items
    .map(
      (item) => `
      <tr>
        <td style="padding:12px 0;border-bottom:1px solid #EAE5DA;font-size:14px;color:#111111;">
          <strong>${escapeHtml(item.productName)}</strong><br/>
          <span style="color:#666666;font-size:12px;">${escapeHtml(item.size)} · ${escapeHtml(item.color)} · Qty ${Number(item.quantity)}</span>
        </td>
        <td style="padding:12px 0;border-bottom:1px solid #EAE5DA;font-size:14px;color:#111111;text-align:right;">
          ${fmt(Number(item.unitPrice) * Number(item.quantity))}
        </td>
      </tr>`,
    )
    .join('');

  return `
  <!doctype html>
  <html>
    <body style="margin:0;padding:32px 16px;background:#F4F1EA;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#222222;">
      <div style="max-width:600px;margin:0 auto;background:#FFFFFF;border:1px solid #DDD7CB;">
        <div style="background:#111111;color:#F4F1EA;padding:28px 32px;text-align:center;">
          <p style="margin:0;font-size:20px;font-weight:700;letter-spacing:0.22em;">AVEZQARIO</p>
          <p style="margin:8px 0 0;font-size:11px;letter-spacing:0.18em;color:#B5A58D;">BUILT DIFFERENT. WORN DIFFERENT.</p>
        </div>
        <div style="padding:32px;">
          <p style="margin:0 0 8px;font-size:12px;letter-spacing:0.14em;color:#777777;text-transform:uppercase;">Order Confirmed</p>
          <h1 style="margin:0 0 16px;font-size:24px;color:#111111;">Thank you, ${escapeHtml(order.customerName)}.</h1>
          <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#555555;">
            We have received your order <strong>${escapeHtml(order.orderNumber)}</strong>. Our Surat, India studio team will prepare your pieces with care and dispatch them shortly.
          </p>
          <table style="width:100%;border-collapse:collapse;margin-bottom:24px;">
            <thead>
              <tr>
                <th style="text-align:left;padding-bottom:8px;border-bottom:2px solid #111111;font-size:11px;text-transform:uppercase;letter-spacing:0.1em;color:#666666;">Item</th>
                <th style="text-align:right;padding-bottom:8px;border-bottom:2px solid #111111;font-size:11px;text-transform:uppercase;letter-spacing:0.1em;color:#666666;">Amount (${escapeHtml(cur)})</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
          <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:24px;">
            <tr><td style="padding:4px 0;color:#666666;">Subtotal</td><td style="text-align:right;">${fmt(order.subtotal)}</td></tr>
            ${order.discount ? `<tr><td style="padding:4px 0;color:#666666;">Discount</td><td style="text-align:right;">-${fmt(order.discount)}</td></tr>` : ''}
            <tr><td style="padding:4px 0;color:#666666;">Shipping</td><td style="text-align:right;">${order.shippingFee === 0 ? 'Complimentary' : fmt(order.shippingFee)}</td></tr>
            ${order.tax ? `<tr><td style="padding:4px 0;color:#666666;">Tax</td><td style="text-align:right;">${fmt(order.tax)}</td></tr>` : ''}
            ${order.dutyAmount ? `<tr><td style="padding:4px 0;color:#666666;">Import Duties (DDP)</td><td style="text-align:right;">${fmt(order.dutyAmount)}</td></tr>` : ''}
            <tr><td style="padding:12px 0 0;border-top:1px solid #DDD7CB;font-weight:700;color:#111111;">Total (${escapeHtml(cur)})</td><td style="padding:12px 0 0;border-top:1px solid #DDD7CB;text-align:right;font-weight:700;color:#111111;">${fmt(order.totalAmount)}</td></tr>
          </table>
          ${
            cur !== 'INR' && order.inrTotalAmount
              ? `<p style="margin:0 0 18px;font-size:12px;color:#666666;">Merchant INR Accounting Reference: ${formatInrServer(order.inrTotalAmount)}${order.exchangeRate ? ` (1 INR = ${order.exchangeRate} ${escapeHtml(cur)})` : ''}. ${escapeHtml(order.dutyDisclosureText || '')}</p>`
              : ''
          }
          <div style="background:#F4F1EA;padding:16px;font-size:13px;line-height:1.6;">
            <p style="margin:0 0 6px;font-weight:600;color:#111111;">Shipping Address</p>
            <p style="margin:0;color:#444444;">
              ${escapeHtml(order.customerName)}<br/>
              ${escapeHtml(order.shippingAddress.line1)}${order.shippingAddress.line2 ? `, ${escapeHtml(order.shippingAddress.line2)}` : ''}<br/>
              ${escapeHtml(order.shippingAddress.city)}, ${escapeHtml(order.shippingAddress.state)} ${escapeHtml(order.shippingAddress.pinCode)}<br/>
              ${order.shippingAddress.countryName ? `${escapeHtml(order.shippingAddress.countryName)}<br/>` : ''}
              ${escapeHtml(order.customerPhone)}
            </p>
            <p style="margin:10px 0 0;color:#666666;font-size:12px;">
              Payment: ${escapeHtml(order.paymentMethod.toUpperCase())} · Currency: ${escapeHtml(cur)} · Status: ${escapeHtml(order.paymentStatus.toUpperCase())}
            </p>
          </div>
        </div>
        <div style="padding:20px 32px;border-top:1px solid #EAE5DA;font-size:12px;color:#777777;text-align:center;">
          Need help? Reply to this email or contact AVEZQARIO support (Surat, Gujarat, India).
        </div>
      </div>
    </body>
  </html>`;
}

function buildAdminOtpEmail(params: {
  purpose: 'login' | 'reset';
  otp: string;
}): { subject: string; html: string; text: string } {
  const isReset = params.purpose === 'reset';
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
            <p style="margin:0;font-family:monospace;font-size:32px;font-weight:700;letter-spacing:0.24em;color:#111111;">${escapeHtml(params.otp)}</p>
          </div>
          <p style="margin:0;font-size:12px;line-height:1.6;color:#666666;">
            This code expires in <strong>5 minutes</strong> and can only be used once. If you did not initiate this request, ignore this email and review your administrator credentials immediately.
          </p>
        </div>
      </div>
    </body>
  </html>`;

  const text = `AVEZQARIO - ${heading}\n\nYour verification code is: ${params.otp}\n\nThis code expires in 5 minutes and can only be used once.`;
  return { subject, html, text };
}

function maskEmailAddress(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return email;
  const visible = local.slice(0, 2);
  return `${visible}${'*'.repeat(Math.max(2, local.length - 2))}@${domain}`;
}

// ================= CUSTOMER EMAIL OTP REGISTRATION ENDPOINTS =================

app.post('/api/auth/register/send-otp', async (req: Request, res: Response) => {
  const body = req.body ?? {};
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const confirmPassword = typeof body.confirmPassword === 'string' ? body.confirmPassword : '';

  if (name.length < 2 || name.length > 120) {
    res.status(400).json({ error: 'Enter your full name (2–120 characters).' });
    return;
  }
  if (!isValidCustomerEmail(email)) {
    res.status(400).json({ error: 'Enter a valid email address.' });
    return;
  }
  const pwErr = validateCustomerSignupPassword(password);
  if (pwErr) {
    res.status(400).json({ error: pwErr });
    return;
  }
  if (confirmPassword !== password) {
    res.status(400).json({ error: 'Passwords do not match.' });
    return;
  }

  if (!customerOtpManager.hasConfiguredSecret()) {
    res.status(503).json({
      error: 'OTP_SECRET is not configured on the server. Set a 32-byte random OTP_SECRET to enable email OTP registration.',
      code: 'OTP_SECRET_NOT_CONFIGURED',
    });
    return;
  }
  const emailCfg = getEmailProviderConfig();
  if (!emailCfg.configured) {
    res.status(503).json({
      error:
        'Email service is not configured for OTP delivery. Configure RESEND_API_KEY + EMAIL_FROM (or SMTP variables) on the server.',
      code: 'EMAIL_NOT_CONFIGURED',
    });
    return;
  }
  if (!hasFirebaseAdminCredentials) {
    res.status(503).json({
      error:
        'Firebase Admin credentials (FIREBASE_SERVICE_ACCOUNT_JSON or GOOGLE_APPLICATION_CREDENTIALS) are not configured on the server.',
      code: 'FIREBASE_ADMIN_NOT_CONFIGURED',
    });
    return;
  }

  const clientIp = getRequestClientIp(req);
  const ipRate = customerOtpManager.checkSendRateLimit(`ip:${clientIp}`);
  if (!ipRate.ok) {
    res.status(429).json({
      error: `Too many verification requests. Please try again in ${ipRate.retryAfterSec}s.`,
    });
    return;
  }
  const emailRate = customerOtpManager.checkSendRateLimit(`email:${email}`);
  if (!emailRate.ok) {
    res.status(429).json({
      error: `Too many verification requests for this email. Please try again in ${emailRate.retryAfterSec}s.`,
    });
    return;
  }

  try {
    await adminAuth.getUserByEmail(email);
    res.status(409).json({
      error: 'An account with this email already exists. Please sign in or reset your password.',
      code: 'EMAIL_ALREADY_EXISTS',
    });
    return;
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    if (code && code !== 'auth/user-not-found') {
      res.status(502).json({ error: 'Unable to check account availability right now.' });
      return;
    }
  }

  const challenge = customerOtpManager.createChallenge({ name, email, password });
  const emailContent = buildCustomerOtpEmailContent({ name, otp: challenge.otp });
  const delivery = await sendTransactionalEmail({
    to: email,
    subject: emailContent.subject,
    html: emailContent.html,
    text: emailContent.text,
  });

  if (!delivery.ok) {
    customerOtpManager.invalidateChallenge(challenge.challengeId);
    res.status(delivery.notConfigured ? 503 : 502).json({ error: delivery.error });
    return;
  }

  res.json({
    otpRequired: true,
    challengeId: challenge.challengeId,
    maskedEmail: maskEmailAddress(email),
    expiresInSeconds: 300,
    resendCooldownSeconds: 60,
  });
});

app.post('/api/auth/register/resend-otp', async (req: Request, res: Response) => {
  if (!customerOtpManager.hasConfiguredSecret()) {
    res.status(503).json({ error: 'OTP_SECRET is not configured on the server.' });
    return;
  }
  const emailCfg = getEmailProviderConfig();
  if (!emailCfg.configured) {
    res.status(503).json({ error: 'Email service is not configured for OTP delivery.' });
    return;
  }
  const challengeId = typeof req.body?.challengeId === 'string' ? req.body.challengeId.trim() : '';
  if (!challengeId) {
    res.status(400).json({ error: 'Verification challenge ID is required.' });
    return;
  }
  const prep = customerOtpManager.prepareResend(challengeId);
  if (!prep.ok) {
    res.status(prep.status).json({
      error: prep.error,
      cooldownRemainingSec: prep.cooldownRemainingSec,
    });
    return;
  }
  const emailContent = buildCustomerOtpEmailContent({ name: prep.name, otp: prep.otp });
  const delivery = await sendTransactionalEmail({
    to: prep.email,
    subject: emailContent.subject,
    html: emailContent.html,
    text: emailContent.text,
  });
  if (!delivery.ok) {
    res.status(delivery.notConfigured ? 503 : 502).json({ error: delivery.error });
    return;
  }
  res.json({
    sent: true,
    resendCooldownSeconds: prep.cooldownRemainingSec,
    message: 'A new 6-digit verification code has been sent to your email.',
  });
});

app.post('/api/auth/register/verify-otp', async (req: Request, res: Response) => {
  if (!customerOtpManager.hasConfiguredSecret()) {
    res.status(503).json({ error: 'OTP_SECRET is not configured on the server.' });
    return;
  }
  if (!hasFirebaseAdminCredentials) {
    res.status(503).json({ error: 'Firebase Admin credentials are not configured on the server.' });
    return;
  }
  const challengeId = typeof req.body?.challengeId === 'string' ? req.body.challengeId.trim() : '';
  const otp = typeof req.body?.otp === 'string' ? req.body.otp.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!challengeId || !otp || !password) {
    res.status(400).json({ error: 'Verification session, 6-digit OTP, and password are required.' });
    return;
  }

  const verified = customerOtpManager.verifyChallenge(challengeId, otp, password);
  if (!verified.ok) {
    res.status(verified.status).json({ error: verified.error });
    return;
  }

  // Create verified Firebase Auth user using Admin SDK only after BOTH OTP & password hash are confirmed
  try {
    const userRecord = await adminAuth.createUser({
      email: verified.email,
      password,
      displayName: verified.name,
      emailVerified: true,
    });
    if (adminDb) {
      await adminDb.collection('users').doc(userRecord.uid).set(
        {
          uid: userRecord.uid,
          name: verified.name,
          email: verified.email,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        { merge: true },
      );
    }
    const customToken = await adminAuth.createCustomToken(userRecord.uid);
    res.status(201).json({
      verified: true,
      uid: userRecord.uid,
      email: verified.email,
      customToken,
    });
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    if (code === 'auth/email-already-exists') {
      res.status(409).json({
        error: 'An account with this email already exists. Please sign in instead.',
      });
      return;
    }
    console.error('Customer OTP account activation failed:', err);
    res.status(502).json({ error: 'Unable to activate verified account right now.' });
  }
});

// Health check
app.get('/api/health', (_req, res) => {
  const rzp = getRazorpayCredentials();
  const emailCfg = getEmailProviderConfig();
  res.json({
    ok: true,
    brand: 'AVEZQARIO',
    razorpayConfigured: rzp.configured,
    emailConfigured: emailCfg.configured,
  });
});

// ================= ADMIN AUTHENTICATION & OTP ENDPOINTS =================

app.get('/api/admin/auth/session', (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const emailCfg = getEmailProviderConfig();
  const token = extractAdminCookieToken(req);
  const session = adminAuthManager.verifySessionToken(token);

  res.json({
    authenticated: Boolean(session),
    setupRequired: adminAuthManager.isSetupRequired(),
    setupTokenConfigured: adminAuthManager.hasConfiguredSetupToken(),
    otpSecretConfigured: adminAuthManager.hasConfiguredSecret(),
    emailConfigured: emailCfg.configured,
    emailProvider: emailCfg.provider,
    firebaseBridgeConfigured: hasFirebaseAdminCredentials,
    email: session?.email ?? null,
    expiresAt: session?.exp ?? null,
  });
});

app.post('/api/admin/auth/setup', (req: Request, res: Response) => {
  if (!verifyAdminCsrf(req)) {
    res.status(403).json({ error: 'Cross-origin request blocked.' });
    return;
  }
  const body = req.body ?? {};
  const setupToken =
    typeof body.setupToken === 'string'
      ? body.setupToken.trim()
      : typeof req.headers['x-admin-setup-token'] === 'string'
        ? req.headers['x-admin-setup-token'].trim()
        : '';
  const email = typeof body.email === 'string' ? body.email.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const confirmPassword = typeof body.confirmPassword === 'string' ? body.confirmPassword : '';

  if (password !== confirmPassword) {
    res.status(400).json({ error: 'Passwords do not match.' });
    return;
  }

  const claimed = adminAuthManager.claimInitialPassword(email, password, setupToken);
  if (!claimed.ok) {
    res.status(claimed.status).json({ error: claimed.error });
    return;
  }

  res.status(201).json({
    configured: true,
    message: 'Administrator password saved. Sign in with your email and password to receive your login OTP.',
  });
});

app.post('/api/admin/auth/login', async (req: Request, res: Response) => {
  if (!verifyAdminCsrf(req)) {
    res.status(403).json({ error: 'Cross-origin request blocked.' });
    return;
  }
  const body = req.body ?? {};
  const email = typeof body.email === 'string' ? body.email.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const rememberMe = Boolean(body.rememberMe);

  if (!email || !password) {
    res.status(400).json({ error: 'Administrator email and password are required.' });
    return;
  }

  if (!adminAuthManager.hasConfiguredSecret()) {
    res.status(503).json({
      error: 'OTP_SECRET is not configured on the server. Set a 32-byte random OTP_SECRET before signing in.',
      otpSecretNotConfigured: true,
    });
    return;
  }

  // Enforce mandatory email OTP: fail closed when no email provider is configured.
  const emailCfg = getEmailProviderConfig();
  if (!emailCfg.configured) {
    res.status(503).json({
      error:
        'Email service is not configured for mandatory admin OTP delivery. Configure RESEND_API_KEY + EMAIL_FROM or EMAIL_HOST, EMAIL_PORT, EMAIL_USER, and EMAIL_PASSWORD.',
      emailNotConfigured: true,
    });
    return;
  }

  const rateKey = `login:${getRequestClientIp(req)}:${email.toLowerCase()}`;
  const credCheck = adminAuthManager.checkLoginCredentials(email, password, rateKey);
  if (!credCheck.ok) {
    res.status(credCheck.status).json({ error: credCheck.error });
    return;
  }

  const challenge = adminAuthManager.createOtpChallenge({
    email: credCheck.normalizedEmail,
    purpose: 'login',
    rememberMe,
  });
  const emailContent = buildAdminOtpEmail({ purpose: 'login', otp: challenge.otp });
  const delivery = await sendTransactionalEmail({
    to: credCheck.normalizedEmail,
    subject: emailContent.subject,
    html: emailContent.html,
    text: emailContent.text,
  });

  if (!delivery.ok) {
    adminAuthManager.invalidateChallenge(challenge.challengeId);
    res.status(delivery.notConfigured ? 503 : 502).json({
      error: delivery.error,
      emailNotConfigured: Boolean(delivery.notConfigured),
    });
    return;
  }

  res.json({
    otpRequired: true,
    challengeId: challenge.challengeId,
    maskedEmail: maskEmailAddress(credCheck.normalizedEmail),
    expiresInSeconds: 300,
    resendCooldownSeconds: 60,
  });
});

// Optional Firebase Custom Token bridge (ONLY works when Firebase Admin service account is configured)
app.post('/api/admin/auth/firebase-token', requireAdminSession, async (req: AuthRequest, res: Response) => {
  if (!verifyAdminCsrf(req)) {
    res.status(403).json({ error: 'Cross-origin request blocked.' });
    return;
  }
  if (!hasFirebaseAdminCredentials) {
    res.status(503).json({
      error:
        'Firebase Admin credentials (GOOGLE_APPLICATION_CREDENTIALS or FIREBASE_SERVICE_ACCOUNT_JSON) are not configured on the server.',
    });
    return;
  }
  try {
    const adminEmail = req.adminSession!.email;
    const userRecord = await adminAuth.getUserByEmail(adminEmail);
    const customToken = await adminAuth.createCustomToken(userRecord.uid, {
      admin: true,
      email: userRecord.email || adminEmail,
    });
    res.json({ customToken, uid: userRecord.uid });
  } catch (err) {
    console.error('Admin custom token bridge failed:', err);
    res.status(502).json({
      error:
        'Unable to mint Firebase Admin custom token. Confirm the administrator email exists in Firebase Authentication and service account permissions are valid.',
    });
  }
});

app.post('/api/admin/auth/resend-otp', async (req: Request, res: Response) => {
  if (!verifyAdminCsrf(req)) {
    res.status(403).json({ error: 'Cross-origin request blocked.' });
    return;
  }
  if (!adminAuthManager.hasConfiguredSecret()) {
    res.status(503).json({
      error: 'OTP_SECRET is not configured on the server.',
      otpSecretNotConfigured: true,
    });
    return;
  }
  const challengeId = typeof req.body?.challengeId === 'string' ? req.body.challengeId.trim() : '';
  if (!challengeId) {
    res.status(400).json({ error: 'Verification challenge is missing. Restart login.' });
    return;
  }

  // Handle generic unbacked challenge IDs cleanly without leaking unauthorized email status
  if (challengeId.startsWith('otp_decoy_')) {
    res.json({
      sent: true,
      resendCooldownSeconds: 60,
      message: 'If this verification session is valid, a fresh code has been sent.',
    });
    return;
  }

  const prep = adminAuthManager.prepareResendOtp(challengeId);
  if (!prep.ok) {
    res.status(prep.status).json({
      error: prep.error,
      cooldownRemainingSec: prep.cooldownRemainingSec,
    });
    return;
  }

  const emailContent = buildAdminOtpEmail({ purpose: prep.purpose, otp: prep.otp });
  const delivery = await sendTransactionalEmail({
    to: prep.email,
    subject: emailContent.subject,
    html: emailContent.html,
    text: emailContent.text,
  });

  if (!delivery.ok) {
    res.status(delivery.notConfigured ? 503 : 502).json({
      error: delivery.error,
      emailNotConfigured: Boolean(delivery.notConfigured),
    });
    return;
  }

  res.json({
    sent: true,
    resendCooldownSeconds: prep.cooldownRemainingSec,
    message: 'A new 6-digit verification code has been sent to your email.',
  });
});

app.post('/api/admin/auth/verify-otp', (req: Request, res: Response) => {
  if (!verifyAdminCsrf(req)) {
    res.status(403).json({ error: 'Cross-origin request blocked.' });
    return;
  }
  if (!adminAuthManager.hasConfiguredSecret()) {
    res.status(503).json({
      error: 'OTP_SECRET is not configured on the server.',
      otpSecretNotConfigured: true,
    });
    return;
  }
  const challengeId = typeof req.body?.challengeId === 'string' ? req.body.challengeId.trim() : '';
  const otp = typeof req.body?.otp === 'string' ? req.body.otp.trim() : '';
  if (!challengeId || !otp) {
    res.status(400).json({ error: 'Verification challenge and 6-digit code are required.' });
    return;
  }

  const verified = adminAuthManager.verifyOtpChallenge(challengeId, otp, 'login');
  if (!verified.ok) {
    res.status(verified.status).json({ error: verified.error });
    return;
  }

  const session = adminAuthManager.issueSessionToken(verified.email, verified.rememberMe);
  setAdminSessionCookie(req, res, session.token, session.maxAgeMs);
  res.json({
    authenticated: true,
    email: verified.email,
    expiresAt: session.expiresAt,
  });
});

app.post('/api/admin/auth/forgot-password', async (req: Request, res: Response) => {
  if (!verifyAdminCsrf(req)) {
    res.status(403).json({ error: 'Cross-origin request blocked.' });
    return;
  }
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Enter a valid email address.' });
    return;
  }

  if (!adminAuthManager.hasConfiguredSecret()) {
    res.status(503).json({
      error: 'OTP_SECRET is not configured on the server. Set a 32-byte random OTP_SECRET before resetting passwords.',
      otpSecretNotConfigured: true,
    });
    return;
  }
  const emailCfg = getEmailProviderConfig();
  if (!emailCfg.configured) {
    res.status(503).json({
      error:
        'Email service is not configured. Add RESEND_API_KEY and EMAIL_FROM in server environment secrets.',
      emailNotConfigured: true,
    });
    return;
  }

  // Never reveal whether an unauthorized email is registered
  if (!isAuthorizedAdminEmail(email) || adminAuthManager.isSetupRequired()) {
    res.json({
      otpRequired: true,
      challengeId: `otp_decoy_${crypto.randomBytes(12).toString('hex')}`,
      resendCooldownSeconds: 60,
      message: 'If this email is an authorized administrator account, a reset verification code has been sent.',
    });
    return;
  }

  const challenge = adminAuthManager.createOtpChallenge({
    email,
    purpose: 'reset',
    rememberMe: false,
  });
  const emailContent = buildAdminOtpEmail({ purpose: 'reset', otp: challenge.otp });
  const delivery = await sendTransactionalEmail({
    to: email,
    subject: emailContent.subject,
    html: emailContent.html,
    text: emailContent.text,
  });

  if (!delivery.ok) {
    adminAuthManager.invalidateChallenge(challenge.challengeId);
    res.status(delivery.notConfigured ? 503 : 502).json({
      error: delivery.error,
      emailNotConfigured: Boolean(delivery.notConfigured),
    });
    return;
  }

  res.json({
    otpRequired: true,
    challengeId: challenge.challengeId,
    resendCooldownSeconds: 60,
    message: 'If this email is an authorized administrator account, a reset verification code has been sent.',
  });
});

app.post('/api/admin/auth/verify-reset-otp', (req: Request, res: Response) => {
  if (!verifyAdminCsrf(req)) {
    res.status(403).json({ error: 'Cross-origin request blocked.' });
    return;
  }
  if (!adminAuthManager.hasConfiguredSecret()) {
    res.status(503).json({
      error: 'OTP_SECRET is not configured on the server.',
      otpSecretNotConfigured: true,
    });
    return;
  }
  const challengeId = typeof req.body?.challengeId === 'string' ? req.body.challengeId.trim() : '';
  const otp = typeof req.body?.otp === 'string' ? req.body.otp.trim() : '';
  if (!challengeId || !otp) {
    res.status(400).json({ error: 'Verification challenge and 6-digit code are required.' });
    return;
  }

  const verified = adminAuthManager.verifyOtpChallenge(challengeId, otp, 'reset');
  if (!verified.ok || !verified.resetToken) {
    res.status(verified.ok ? 401 : verified.status).json({
      error: verified.ok ? 'Invalid verification code.' : verified.error,
    });
    return;
  }

  res.json({
    verified: true,
    resetToken: verified.resetToken,
  });
});

app.post('/api/admin/auth/reset-password', (req: Request, res: Response) => {
  if (!verifyAdminCsrf(req)) {
    res.status(403).json({ error: 'Cross-origin request blocked.' });
    return;
  }
  const resetToken = typeof req.body?.resetToken === 'string' ? req.body.resetToken.trim() : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

  if (!resetToken) {
    res.status(400).json({ error: 'Verified reset authorization is required.' });
    return;
  }
  if (newPassword !== confirmPassword) {
    res.status(400).json({ error: 'New password and confirmation do not match.' });
    return;
  }
  const strengthErr = validatePasswordStrength(newPassword);
  if (strengthErr) {
    res.status(400).json({ error: strengthErr });
    return;
  }

  const done = adminAuthManager.completePasswordReset(resetToken, newPassword);
  if (!done.ok) {
    res.status(done.status).json({ error: done.error });
    return;
  }

  clearAdminSessionCookie(req, res);
  res.json({
    reset: true,
    message: 'Password updated and all previous admin sessions revoked. Please sign in with your new password.',
  });
});

app.post('/api/admin/auth/logout', (req: Request, res: Response) => {
  if (!verifyAdminCsrf(req)) {
    res.status(403).json({ error: 'Cross-origin request blocked.' });
    return;
  }
  const token = extractAdminCookieToken(req);
  if (token) {
    adminAuthManager.revokeSessionToken(token);
  }
  clearAdminSessionCookie(req, res);
  res.json({ ok: true, authenticated: false });
});

// Server-side protected verification endpoint for admin dashboard & security audits
app.get('/api/admin/protected-check', requireAdminSession, (req: AuthRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    ok: true,
    email: req.adminSession!.email,
    expiresAt: req.adminSession!.exp,
  });
});

// ================= AI TOOLS & SEO KEYWORD ENGINE (ADMIN ONLY) =================

app.get('/api/admin/ai/status', requireAdminSession, (_req: AuthRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    configured: isGeminiConfigured(),
    model: 'gemini-4-hydrogen',
    searchGrounding: true,
  });
});

app.post('/api/admin/ai/seo-research', requireAdminSession, async (req: AuthRequest, res: Response) => {
  if (!verifyAdminCsrf(req)) {
    res.status(403).json({ error: 'Cross-origin request blocked.' });
    return;
  }
  if (!isGeminiConfigured()) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured in server environment secrets.',
      aiNotConfigured: true,
    });
    return;
  }
  const body = req.body ?? {};
  const products = Array.isArray(body.products) ? body.products.slice(0, 40) : [];
  const categories = Array.isArray(body.categories) ? body.categories.slice(0, 30) : [];
  const siteSettings = body.siteSettings && typeof body.siteSettings === 'object' ? body.siteSettings : {};
  const focusTopic = typeof body.focusTopic === 'string' ? body.focusTopic.trim().slice(0, 200) : '';
  const targetMarket = typeof body.targetMarket === 'string' ? body.targetMarket.trim().slice(0, 60) : 'India';

  try {
    const result = await runSeoKeywordResearch({
      focusTopic,
      targetMarket,
      siteSettings,
      categories,
      products,
    });
    res.json(result);
  } catch (err) {
    const formatted = formatGeminiError(err);
    console.warn(`[AI SEO] ${formatted.status}: ${formatted.message}`);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/admin/ai/manage', requireAdminSession, async (req: AuthRequest, res: Response) => {
  if (!verifyAdminCsrf(req)) {
    res.status(403).json({ error: 'Cross-origin request blocked.' });
    return;
  }
  if (!isGeminiConfigured()) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured in server environment secrets.',
      aiNotConfigured: true,
    });
    return;
  }
  const body = req.body ?? {};
  const command = typeof body.command === 'string' ? body.command.trim() : '';
  if (command.length < 2 || command.length > 1500) {
    res.status(400).json({ error: 'Enter a clear admin request or command (2–1500 characters).' });
    return;
  }
  const storeContext = (body.storeContext && typeof body.storeContext === 'object'
    ? body.storeContext
    : null) as AiCopilotStoreContext | null;
  if (!storeContext || !Array.isArray(storeContext.orders) || !Array.isArray(storeContext.products)) {
    res.status(400).json({ error: 'Store snapshot is missing or invalid.' });
    return;
  }
  const history = Array.isArray(body.history)
    ? body.history
        .filter(
          (h: unknown): h is { role: 'user' | 'assistant'; text: string } =>
            Boolean(h) &&
            typeof h === 'object' &&
            ((h as { role?: string }).role === 'user' || (h as { role?: string }).role === 'assistant') &&
            typeof (h as { text?: string }).text === 'string',
        )
        .slice(-6)
    : [];

  try {
    const result = await runAdminCopilot({
      command,
      history,
      storeContext,
    });
    res.json(result);
  } catch (err) {
    const formatted = formatGeminiError(err);
    console.warn(`[AI Copilot] ${formatted.status}: ${formatted.message}`);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// ================= NAVIGATION VALIDATION (ADMIN ONLY) =================

app.post('/api/admin/navigation/validate', requireAdminSession, (req: AuthRequest, res: Response) => {
  if (!verifyAdminCsrf(req)) {
    res.status(403).json({ error: 'Cross-origin request blocked.' });
    return;
  }
  const body = req.body ?? {};
  const result = validateAndNormalizeNavigationTree(body.items);
  if (!result.valid) {
    res.status(400).json({
      valid: false,
      errors: result.errors,
      error: result.errors[0] || 'Navigation configuration is invalid.',
    });
    return;
  }
  res.json({
    valid: true,
    items: result.items,
    totalCount: result.totalCount,
  });
});

// ================= PDP FAQ & ACCORDION VALIDATION (ADMIN ONLY) =================

app.post('/api/admin/pdp-faq/validate', requireAdminSession, (req: AuthRequest, res: Response) => {
  if (!verifyAdminCsrf(req)) {
    res.status(403).json({ error: 'Cross-origin request blocked.' });
    return;
  }
  const body = req.body ?? {};
  const itemsRes = validateAndNormalizePdpFaqItems(body.items);
  if (!itemsRes.valid) {
    res.status(400).json({
      valid: false,
      errors: itemsRes.errors,
      error: itemsRes.errors[0] || 'Invalid PDP FAQ items.',
    });
    return;
  }
  const normalizedStyle = validateAndNormalizePdpFaqStyle(body.style);
  const customFaq = body.customFaq ? normalizeProductCustomFaq(body.customFaq) : undefined;
  res.json({
    valid: true,
    items: itemsRes.items,
    style: normalizedStyle,
    ...(customFaq ? { customFaq } : {}),
  });
});

// Public Contact Form Inquiry (honest delivery via SMTP/Resend if configured)
const contactRateBuckets = new Map<string, { count: number; resetAt: number }>();

app.post('/api/contact', async (req: Request, res: Response) => {
  const clientIp = getRequestClientIp(req);
  const now = Date.now();
  const bucket = contactRateBuckets.get(clientIp);
  if (bucket && bucket.resetAt > now && bucket.count >= 6) {
    res.status(429).json({
      sent: false,
      error: 'Too many inquiries sent from this network. Please wait a few minutes or message us on WhatsApp.',
    });
    return;
  }
  if (!bucket || bucket.resetAt <= now) {
    contactRateBuckets.set(clientIp, { count: 1, resetAt: now + 15 * 60 * 1000 });
  } else {
    bucket.count += 1;
  }

  const body = req.body ?? {};
  const name = isSafeString(body.name, 2, 120) ? body.name.trim() : '';
  const email = isSafeString(body.email, 4, 160) ? body.email.trim().toLowerCase() : '';
  const subject = isSafeString(body.subject, 2, 140) ? body.subject.trim() : 'Storefront Inquiry';
  const message = isSafeString(body.message, 8, 2000) ? body.message.trim() : '';

  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !message) {
    res.status(400).json({
      sent: false,
      error: 'Please provide your name, a valid email address, and your message (at least 8 characters).',
    });
    return;
  }

  const emailCfg = getEmailProviderConfig();
  if (!emailCfg.configured) {
    res.status(503).json({
      sent: false,
      status: 'not_configured',
      error: 'Automated contact email is not configured on the server yet. Use our direct email or WhatsApp below.',
    });
    return;
  }

  const html = `
  <!doctype html>
  <html>
    <body style="margin:0;padding:24px;background:#F4F1EA;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111111;">
      <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #DDD7CB;padding:28px;">
        <p style="margin:0 0 8px;font-size:11px;letter-spacing:0.18em;color:#777777;">AVEZQARIO CONTACT INQUIRY</p>
        <h2 style="margin:0 0 16px;font-size:20px;">${escapeHtml(subject)}</h2>
        <p style="margin:0 0 6px;font-size:13px;"><strong>From:</strong> ${escapeHtml(name)} (${escapeHtml(email)})</p>
        <div style="margin-top:16px;padding:16px;background:#F4F1EA;border:1px solid #E5DFD4;font-size:14px;line-height:1.6;white-space:pre-wrap;">${escapeHtml(message)}</div>
      </div>
    </body>
  </html>`;

  const result = await sendTransactionalEmail({
    to: emailCfg.adminNotificationEmail,
    subject: `[AVEZQARIO Contact] ${subject}`,
    html,
    text: `From: ${name} <${email}>\nSubject: ${subject}\n\n${message}`,
  });

  if (!result.ok) {
    res.status(result.notConfigured ? 503 : 502).json({
      sent: false,
      status: result.notConfigured ? 'not_configured' : 'failed',
      error: result.error,
    });
    return;
  }

  res.json({ sent: true, status: 'sent' });
});

// ================= GLOBAL SELLING, FX RATES & INTERNATIONAL SHIPPING =================

app.get('/api/global/config', async (_req: Request, res: Response) => {
  try {
    const { config, fxSync } = await loadAuthoritativeGlobalConfig();
    const caps = getRazorpayCapabilities();
    const shipCfg = getShiprocketConfig();
    res.json({
      config,
      fxSync,
      payments: {
        configured: caps.configured,
        internationalApproved: caps.internationalApproved,
        approvedCurrencies: caps.approvedCurrencies,
      },
      shipping: {
        shiprocketConfigured: shipCfg.configured,
      },
    });
  } catch (err) {
    console.error('Failed to load global config:', err);
    res.status(500).json({ error: 'Unable to load international commerce configuration.' });
  }
});

app.get('/api/global/detect-country', async (req: Request, res: Response) => {
  try {
    const { config } = await loadAuthoritativeGlobalConfig();
    const clientIp = getRequestClientIp(req);
    const detected = await detectCountryFromRequest({
      headers: req.headers,
      clientIp,
      config,
    });
    res.json({
      ...detected,
      autoDetectEnabled: config.autoDetectCountry !== false,
    });
  } catch (err) {
    console.error('Country detection failed:', err);
    res.json({
      countryCode: 'IN',
      currency: 'INR',
      marketName: 'India',
      detectedRawCountry: null,
      supported: true,
      source: 'default_fallback',
      autoDetectEnabled: true,
    });
  }
});

app.get('/api/global/rates', async (req: Request, res: Response) => {
  const force = req.query.force === '1' || req.query.force === 'true';
  try {
    const fx = await fetchLiveFxRates(force);
    res.json(fx);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Unable to sync live exchange rates.',
    });
  }
});

app.post('/api/global/quote', async (req: Request, res: Response) => {
  const body = req.body ?? {};
  try {
    const quote = await buildAuthoritativeServerOrderQuote({
      items: body.items,
      countryCode: body.countryCode,
      discountId: body.discountId,
      overrideShippingInr:
        typeof body.overrideShippingInr === 'number' && body.overrideShippingInr >= 0
          ? body.overrideShippingInr
          : undefined,
    });
    res.json({
      ...quote.breakdown,
      items: quote.items,
    });
  } catch (err) {
    if (err instanceof QuoteValidationError) {
      res.status(err.status).json({ error: err.message, code: err.code });
      return;
    }
    res.status(500).json({ error: 'Unable to calculate server order quote.' });
  }
});

app.post('/api/shipping/quote', async (req: Request, res: Response) => {
  const body = req.body ?? {};
  try {
    const quote = await buildAuthoritativeServerOrderQuote({
      items: body.items,
      countryCode: body.countryCode,
      discountId: body.discountId,
    });
    const quotes = await getInternationalShippingQuotes({
      countryCode: quote.breakdown.countryCode,
      currency: quote.breakdown.currency,
      weightKg: quote.breakdown.totalWeightKg,
      subtotalInr: quote.breakdown.inrSubtotal,
      config: quote.config,
      postalCode: typeof body.postalCode === 'string' ? body.postalCode.trim() : undefined,
    });
    res.json({
      ...quotes,
      breakdown: quote.breakdown,
    });
  } catch (err) {
    if (err instanceof QuoteValidationError) {
      res.status(err.status).json({ error: err.message, code: err.code });
      return;
    }
    res.status(500).json({ error: 'Unable to calculate international shipping quote.' });
  }
});

app.get('/api/shipping/track', async (req: AuthRequest, res: Response) => {
  const adminSession = adminAuthManager.verifySessionToken(extractAdminCookieToken(req));
  if (!adminSession) {
    let customerAuthed = false;
    await new Promise<void>((resolve) => {
      res.once('finish', resolve);
      void requireAuth(req, res, () => {
        customerAuthed = true;
        resolve();
      });
    });
    if (!customerAuthed) return;
  }

  const awb = typeof req.query.awb === 'string' ? req.query.awb.trim() : '';
  if (!awb || awb.length < 4 || awb.length > 80) {
    res.status(400).json({ error: 'Enter a valid AWB tracking number.' });
    return;
  }

  const result = await trackShiprocketAwb(awb);
  res.json(result);
});

app.post('/api/admin/global/verify-razorpay', requireAdminSession, async (req: AuthRequest, res: Response) => {
  if (!verifyAdminCsrf(req)) {
    res.status(403).json({ error: 'Cross-origin request blocked.' });
    return;
  }
  const caps = getRazorpayCapabilities();
  const rzp = getRazorpayCredentials();
  if (!rzp.configured) {
    res.json({
      ok: false,
      configured: false,
      internationalApproved: false,
      approvedCurrencies: [],
      alternativeGateways: caps.alternativeGateways,
      message:
        'RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are not configured in server environment secrets yet.',
    });
    return;
  }

  const probeCurrency = typeof req.body?.probeCurrency === 'string'
    ? (req.body.probeCurrency.trim().toUpperCase() as CurrencyCode)
    : undefined;

  const check = await verifyRazorpayAccountCapabilities({
    keyId: rzp.keyId,
    keySecret: rzp.keySecret,
    internationalApproved: caps.internationalApproved,
    probeForeignCurrency: probeCurrency,
  });

  res.json({
    ...check,
    configured: caps.configured,
    internationalApproved: caps.internationalApproved,
    approvedCurrencies: caps.approvedCurrencies,
    alternativeGateways: caps.alternativeGateways,
  });
});

app.post('/api/admin/global/test-shiprocket', requireAdminSession, async (req: AuthRequest, res: Response) => {
  if (!verifyAdminCsrf(req)) {
    res.status(403).json({ error: 'Cross-origin request blocked.' });
    return;
  }
  const result = await testShiprocketConnection();
  res.json(result);
});

app.post('/api/admin/shipping/book-international', requireAdminSession, async (req: AuthRequest, res: Response) => {
  if (!verifyAdminCsrf(req)) {
    res.status(403).json({ error: 'Cross-origin request blocked.' });
    return;
  }
  const body = req.body ?? {};
  const countryCode = normalizeCountryCode(body.countryCode);
  if (countryCode === 'IN') {
    res.status(400).json({ error: 'International shipment booking applies to non-India export orders.' });
    return;
  }
  const items = Array.isArray(body.items) ? body.items : [];
  if (!isSafeString(body.orderNumber, 3, 40) || !isSafeString(body.customerName, 2, 120) || items.length === 0) {
    res.status(400).json({ error: 'Incomplete order details for international shipment booking.' });
    return;
  }

  const result = await bookShiprocketInternationalOrder({
    orderNumber: String(body.orderNumber),
    orderDate: String(body.orderDate || new Date().toISOString().slice(0, 10)),
    customerName: String(body.customerName),
    customerEmail: String(body.customerEmail || ''),
    customerPhone: String(body.customerPhone || ''),
    addressLine1: String(body.addressLine1 || ''),
    addressLine2: body.addressLine2 ? String(body.addressLine2) : '',
    city: String(body.city || ''),
    state: String(body.state || ''),
    countryCode,
    countryName: String(body.countryName || countryCode),
    pinCode: String(body.pinCode || '000000'),
    items: items.map((i: Record<string, unknown>) => ({
      name: String(i.productName || i.name || 'AVEZQARIO Apparel'),
      sku: String(i.sku || 'AVZ-SKU'),
      quantity: Math.max(1, Number(i.quantity) || 1),
      unitPriceInr: Math.max(1, Number(i.inrUnitPrice || i.unitPrice) || 1000),
      hsn: String(i.hsnCode || body.hsnCode || '61091000'),
    })),
    subtotalInr: Math.max(1, Number(body.inrSubtotal || body.subtotal) || 1000),
    weightKg: Math.max(0.5, Number(body.weightKg) || 0.5),
  });

  if (!result.ok) {
    res.status(result.notConfigured ? 503 : 502).json(result);
    return;
  }
  res.json(result);
});

// Public payment configuration status (never exposes secret key)
app.get('/api/payments/config', (_req, res) => {
  const caps = getRazorpayCapabilities();
  const shipCfg = getShiprocketConfig();
  res.json({
    provider: 'razorpay',
    configured: caps.configured,
    internationalConfigured: caps.internationalApproved,
    currency: 'INR',
    supportedDomesticCurrencies: caps.supportedDomesticCurrencies,
    approvedCurrencies: caps.approvedCurrencies,
    alternativeGateways: caps.alternativeGateways,
    shiprocketConfigured: shipCfg.configured,
    keyId: caps.configured ? caps.keyId : null,
    methods: {
      razorpay: { configured: caps.configured, internationalConfigured: caps.internationalApproved },
      upi: { configured: false, note: 'UPI is supported for Indian INR orders via Razorpay.' },
      cod: { supported: true, domesticOnly: true },
      bankTransfer: { supported: true, domesticOnly: true },
    },
    message: !caps.configured
      ? 'Razorpay credentials (RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET) are not configured on the server yet. Add them in environment secrets to accept live Indian online payments.'
      : !caps.internationalApproved
        ? 'Razorpay Indian (INR) payments are ready. International multi-currency checkout remains disabled until RAZORPAY_INTERNATIONAL_APPROVED=true is confirmed after Razorpay export onboarding.'
        : `Razorpay domestic (INR) and approved international currencies (${caps.approvedCurrencies.join(', ')}) are enabled.`,
  });
});

// Admin-only email provider status (protected by verified Admin OTP session)
app.get('/api/emails/status', requireAdminSession, (_req: AuthRequest, res: Response) => {
  const emailCfg = getEmailProviderConfig();
  res.json({
    configured: emailCfg.configured,
    provider: emailCfg.provider,
    fromAddress: emailCfg.configured ? emailCfg.emailFrom : null,
    adminNotificationEmail: emailCfg.adminNotificationEmail,
    setupHint: emailCfg.configured
      ? `Email provider (${emailCfg.provider.toUpperCase()}) is configured and ready to send live emails.`
      : 'Set EMAIL_HOST, EMAIL_PORT, EMAIL_USER, EMAIL_PASSWORD (or RESEND_API_KEY and EMAIL_FROM) in server environment secrets to send real emails.',
  });
});

// Send real order confirmation email (never fakes success)
app.post('/api/emails/order-confirmation', async (req: AuthRequest, res: Response) => {
  const body = req.body ?? {};
  const forceRetry = Boolean(body.forceRetry);
  const adminToken = extractAdminCookieToken(req);
  const adminSession = adminAuthManager.verifySessionToken(adminToken);

  if (forceRetry) {
    if (!adminSession) {
      res.status(403).json({ sent: false, status: 'failed', error: 'Verified admin OTP session required to retry order emails.' });
      return;
    }
  } else if (!adminSession) {
    let customerAuthed = false;
    await new Promise<void>((resolve) => {
      res.once('finish', resolve);
      void requireAuth(req, res, () => {
        customerAuthed = true;
        resolve();
      });
    });
    if (!customerAuthed) return;
  }

  const emailCfg = getEmailProviderConfig();
  if (!emailCfg.configured) {
    res.status(503).json({
      sent: false,
      status: 'not_configured',
      error: 'Email service not configured. Add SMTP or Resend credentials in server environment secrets.',
    });
    return;
  }

  const orderId = isSafeString(body.orderId, 3, 128) ? body.orderId.trim() : '';
  const orderNumber = isSafeString(body.orderNumber, 3, 40) ? body.orderNumber.trim() : '';
  const customerName = isSafeString(body.customerName, 1, 120) ? body.customerName.trim() : '';
  const customerEmail = isSafeString(body.customerEmail, 4, 160) ? body.customerEmail.trim() : '';
  const customerPhone = isSafeString(body.customerPhone, 8, 22) ? body.customerPhone.trim() : '';
  const orderCurrency = (typeof body.currency === 'string' && body.currency.trim() ? body.currency.trim().toUpperCase() : 'INR') as CurrencyCode;

  if (!orderId || !orderNumber || !customerEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
    res.status(400).json({ sent: false, status: 'failed', error: 'Invalid order email payload.' });
    return;
  }

  // Non-admin callers must prove ownership of the referenced Firestore order via their own ID token.
  if (!adminSession && req.user) {
    const authHeader = req.headers.authorization || '';
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice('Bearer '.length).trim() : '';
    const ownership = await verifyCustomerOrderOwnership({
      orderId,
      userId: req.user.uid,
      customerEmail,
      bearerToken,
    });
    if (!ownership.ok) {
      res.status(ownership.status).json({ sent: false, status: 'failed', error: ownership.error });
      return;
    }
  }

  if (!forceRetry && emailedOrderIds.has(orderId)) {
    res.json({
      sent: true,
      status: 'sent',
      duplicatePrevented: true,
      sentAt: new Date().toISOString(),
    });
    return;
  }

  const items = Array.isArray(body.items) ? body.items.slice(0, 50) : [];
  const addr = body.shippingAddress ?? {};
  const html = buildOrderConfirmationHtml({
    orderNumber,
    customerName: customerName || 'Valued Customer',
    customerEmail,
    customerPhone,
    shippingAddress: {
      line1: String(addr.line1 || ''),
      line2: addr.line2 ? String(addr.line2) : '',
      city: String(addr.city || ''),
      state: String(addr.state || ''),
      pinCode: String(addr.pinCode || ''),
      countryName: addr.countryName ? String(addr.countryName) : undefined,
    },
    items: items.map((i: Record<string, unknown>) => ({
      productName: String(i.productName || 'Item'),
      size: String(i.size || ''),
      color: String(i.color || ''),
      quantity: Number(i.quantity) || 1,
      unitPrice: Number(i.unitPrice) || 0,
    })),
    subtotal: Number(body.subtotal) || 0,
    discount: Number(body.discount) || 0,
    shippingFee: Number(body.shippingFee) || 0,
    tax: Number(body.tax) || 0,
    dutyAmount: Number(body.dutyAmount) || 0,
    dutyMode: body.dutyMode ? String(body.dutyMode) : undefined,
    dutyDisclosureText: body.dutyDisclosureText ? String(body.dutyDisclosureText) : undefined,
    totalAmount: Number(body.totalAmount) || 0,
    currency: orderCurrency,
    inrTotalAmount: Number(body.inrTotalAmount) || undefined,
    exchangeRate: Number(body.exchangeRate) || undefined,
    paymentMethod: String(body.paymentMethod || 'razorpay'),
    paymentStatus: String(body.paymentStatus || 'pending'),
  });

  const formattedTotal = formatServerCurrency(Number(body.totalAmount) || 0, orderCurrency);
  const textSummary = `AVEZQARIO Order Confirmation (${orderNumber}) - Total ${formattedTotal}`;
  const sendResult = await sendTransactionalEmail({
    to: customerEmail,
    subject: `Order Confirmed · ${orderNumber} | AVEZQARIO`,
    html,
    text: textSummary,
  });

  if (!sendResult.ok) {
    res.status(sendResult.notConfigured ? 503 : 502).json({
      sent: false,
      status: sendResult.notConfigured ? 'not_configured' : 'failed',
      error: sendResult.error,
    });
    return;
  }

  emailedOrderIds.add(orderId);

  if (body.notifyAdmin !== false && emailCfg.adminNotificationEmail) {
    sendTransactionalEmail({
      to: emailCfg.adminNotificationEmail,
      subject: `New Order ${orderNumber} · ${formattedTotal}`,
      html,
      text: textSummary,
    }).catch((err) => console.error('Admin notification email failed:', err));
  }

  res.json({
    sent: true,
    status: 'sent',
    sentAt: new Date().toISOString(),
  });
});

// Create a Razorpay order via the official REST API using authoritative server-side pricing
app.post('/api/payments/create-order', requireAuth, async (req: AuthRequest, res: Response) => {
  const caps = getRazorpayCapabilities();
  const rzp = getRazorpayCredentials();
  if (!rzp.configured) {
    res.status(503).json({
      error: 'Online payments are not configured yet.',
      code: 'RAZORPAY_NOT_CONFIGURED',
      setupInstructions: 'Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in server environment secrets and restart the app.',
    });
    return;
  }

  const {
    items,
    countryCode,
    discountId,
    receipt,
    customerName,
    customerEmail,
    settlementCurrency,
    clientExpectedTotal,
    clientExpectedCurrency,
  } = req.body ?? {};
  if (!isSafeString(receipt, 3, 40)) {
    res.status(400).json({ error: 'Invalid order receipt reference.' });
    return;
  }
  if (!Array.isArray(items) || items.length === 0) {
    res.status(400).json({ error: 'Cart items and shipping country are required for authoritative server payment calculation.' });
    return;
  }

  let quote;
  try {
    await loadAuthoritativeCatalog();
    quote = await buildAuthoritativeServerOrderQuote({
      items,
      countryCode,
      discountId,
    });
  } catch (err) {
    if (err instanceof QuoteValidationError) {
      res.status(err.status).json({ error: err.message, code: err.code });
      return;
    }
    res.status(500).json({ error: 'Unable to calculate authoritative order amount.' });
    return;
  }

  const displayCurrency = quote.breakdown.currency;
  const requestedSettlement =
    typeof settlementCurrency === 'string' && settlementCurrency.trim().toUpperCase() === 'INR'
      ? 'INR'
      : displayCurrency;
  const targetCurrency: CurrencyCode = requestedSettlement;
  const targetTotal =
    targetCurrency === 'INR' ? quote.breakdown.inrTotalAmount : quote.breakdown.totalAmount;
  const isIntlCharge = targetCurrency !== 'INR';

  if (clientExpectedTotal !== undefined && clientExpectedTotal !== null) {
    const expectedNum = Number(clientExpectedTotal);
    const expectedCur =
      typeof clientExpectedCurrency === 'string' && clientExpectedCurrency.trim()
        ? clientExpectedCurrency.trim().toUpperCase()
        : targetCurrency;
    const tolerance = targetCurrency === 'INR' ? 1 : 0.02;
    if (
      expectedCur !== targetCurrency ||
      !Number.isFinite(expectedNum) ||
      Math.abs(expectedNum - targetTotal) > tolerance
    ) {
      res.status(409).json({
        error: `Price or currency changed on server (expected ${targetCurrency} ${targetTotal}). Please refresh checkout.`,
        code: 'PRICE_MISMATCH',
        serverTotal: targetTotal,
        serverCurrency: targetCurrency,
        breakdown: quote.breakdown,
      });
      return;
    }
  }

  if (isIntlCharge && !caps.internationalApproved) {
    res.status(503).json({
      error:
        'International card payments are disabled until Razorpay International is confirmed on your merchant account (or Stripe / PayPal / PayGlocal is connected).',
      code: 'INTERNATIONAL_PAYMENT_DISABLED',
      currency: targetCurrency,
      alternativeGateways: caps.alternativeGateways,
    });
    return;
  }

  if (isIntlCharge && !caps.approvedCurrencies.includes(targetCurrency)) {
    res.status(503).json({
      error: `Razorpay is not currently enabled for ${targetCurrency}. Use an approved currency or connect Stripe / PayPal Commerce / PayGlocal for ${targetCurrency} checkout.`,
      code: 'CURRENCY_NOT_APPROVED',
      currency: targetCurrency,
      alternativeGateways: caps.alternativeGateways,
    });
    return;
  }

  const amountMinor = Math.round(targetTotal * 100);
  if (!Number.isFinite(amountMinor) || amountMinor < 100) {
    res.status(400).json({ error: 'Calculated order total is invalid.' });
    return;
  }

  const authHeader = Buffer.from(`${rzp.keyId}:${rzp.keySecret}`).toString('base64');

  try {
    const response = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountMinor,
        currency: targetCurrency,
        receipt: receipt.trim(),
        notes: {
          brand: 'AVEZQARIO',
          userId: req.user!.uid,
          countryCode: quote.breakdown.countryCode,
          displayCurrency,
          chargeCurrency: targetCurrency,
          inrTotalAmount: String(quote.breakdown.inrTotalAmount),
          exchangeRate: String(quote.breakdown.exchangeRate),
          customerName: isSafeString(customerName, 1, 120) ? customerName.trim() : '',
          customerEmail: isSafeString(customerEmail, 3, 160) ? customerEmail.trim() : '',
        },
      }),
    });

    if (!response.ok) {
      const text = await response.text();
      console.error('Razorpay create-order error:', response.status, text);
      res.status(502).json({
        error: isIntlCharge
          ? `Razorpay rejected international order creation in ${targetCurrency}. Confirm international currency activation on Razorpay or use Stripe / PayPal / PayGlocal.`
          : 'Payment gateway could not initialize this order. Please verify your Razorpay credentials.',
        gatewayDetail: text.slice(0, 200),
      });
      return;
    }

    const order = (await response.json()) as { id: string; amount: number; currency: string; receipt: string };
    recordPendingRazorpayOrder({
      razorpayOrderId: order.id,
      userId: req.user!.uid,
      countryCode: quote.breakdown.countryCode,
      expectedCurrency: targetCurrency,
      expectedAmountMinor: amountMinor,
      expectedTotalLocal: targetTotal,
      inrTotalAmount: quote.breakdown.inrTotalAmount,
      exchangeRate: quote.breakdown.exchangeRate,
      createdAt: Date.now(),
    });

    res.json({
      keyId: rzp.keyId,
      razorpayOrderId: order.id,
      amount: order.amount,
      currency: order.currency,
      chargeCurrency: targetCurrency,
      chargeTotal: targetTotal,
      displayCurrency,
      displayTotal: quote.breakdown.totalAmount,
      receipt: order.receipt,
      breakdown: quote.breakdown,
      items: quote.items,
    });
  } catch (error) {
    console.error('Razorpay request failed:', error);
    res.status(502).json({ error: 'Unable to reach Razorpay servers. Please try again.' });
  }
});

// Cryptographic HMAC-SHA256 + gateway order/payment amount & currency verification
app.post('/api/payments/verify', requireAuth, async (req: AuthRequest, res: Response) => {
  const rzp = getRazorpayCredentials();
  if (!rzp.configured) {
    res.status(503).json({
      error: 'Payment verification unavailable because Razorpay credentials are not configured.',
      code: 'RAZORPAY_NOT_CONFIGURED',
    });
    return;
  }

  const { razorpay_order_id, razorpay_payment_id, razorpay_signature, orderId } = req.body ?? {};
  if (
    !isSafeString(razorpay_order_id, 5, 120) ||
    !isSafeString(razorpay_payment_id, 5, 120) ||
    !isSafeString(razorpay_signature, 16, 200)
  ) {
    res.status(400).json({ error: 'Incomplete payment verification payload.' });
    return;
  }

  const safeOrderId =
    typeof orderId === 'string' && /^[a-zA-Z0-9_\-]{3,128}$/.test(orderId.trim())
      ? orderId.trim()
      : null;

  const verification = await verifyRazorpaySignatureAndPayment({
    razorpayOrderId: razorpay_order_id.trim(),
    razorpayPaymentId: razorpay_payment_id.trim(),
    razorpaySignature: razorpay_signature.trim(),
    userId: req.user!.uid,
    keyId: rzp.keyId,
    keySecret: rzp.keySecret,
  });

  if (!verification.verified) {
    res.status(verification.status).json({
      verified: false,
      error: verification.error,
    });
    return;
  }

  // Persist verified payment record and transition owned pending order to 'paid'
  // server-side when Firebase Admin Firestore credentials are configured.
  let serverPersistedPayment = false;
  let serverUpdatedOrder = false;
  let orderUpdateError: string | undefined;
  if (adminDb) {
    try {
      await adminDb.collection('verifiedPayments').doc(verification.razorpayPaymentId).set({
        razorpayOrderId: verification.razorpayOrderId,
        razorpayPaymentId: verification.razorpayPaymentId,
        orderId: safeOrderId,
        userId: req.user!.uid,
        amount: verification.amount,
        amountMinor: verification.amountMinor,
        currency: verification.currency,
        paymentStatus: verification.paymentStatus,
        verifiedAt: new Date().toISOString(),
      });
      serverPersistedPayment = true;
    } catch (err) {
      console.error('Failed to persist verified payment record in Admin Firestore:', err);
    }

    if (safeOrderId) {
      try {
        const orderRef = adminDb.collection('orders').doc(safeOrderId);
        const orderSnap = await orderRef.get();
        if (!orderSnap.exists) {
          orderUpdateError = 'Referenced order document not found for server reconciliation.';
        } else {
          const orderData = orderSnap.data() || {};
          if (orderData.userId !== req.user!.uid) {
            res.status(403).json({
              verified: false,
              error: 'Order ownership mismatch during payment verification.',
            });
            return;
          }
          if (
            typeof orderData.razorpayOrderId === 'string' &&
            orderData.razorpayOrderId &&
            orderData.razorpayOrderId !== verification.razorpayOrderId
          ) {
            res.status(400).json({
              verified: false,
              error: 'Order Razorpay ID mismatch during payment verification.',
            });
            return;
          }
          await orderRef.update({
            paymentStatus: 'paid',
            razorpayOrderId: verification.razorpayOrderId,
            razorpayPaymentId: verification.razorpayPaymentId,
            updatedAt: new Date(),
          });
          serverUpdatedOrder = true;
        }
      } catch (err) {
        console.error('Failed to mark order paid in Admin Firestore:', err);
        orderUpdateError = 'Server payment verified but could not update Firestore order status.';
      }
    }
  }

  res.json({
    ...verification,
    orderId: safeOrderId,
    serverPersistedPayment,
    serverUpdatedOrder,
    authoritativePaymentStatus: serverUpdatedOrder ? 'paid' : 'pending',
    ...(orderUpdateError ? { orderUpdateError } : {}),
  });
});

function areFileUploadsDisabled(): boolean {
  return String(process.env.DISABLE_FILE_UPLOADS || '').trim().toLowerCase() === 'true';
}

// Admin-protected image upload endpoint (requires verified Admin OTP session)
app.post(
  '/api/uploads/image',
  requireAdminSession,
  (req: AuthRequest, res: Response) => {
    if (!verifyAdminCsrf(req)) {
      res.status(403).json({ error: 'Cross-origin request blocked.' });
      return;
    }
    if (areFileUploadsDisabled()) {
      res.status(503).json({
        error: 'Product image uploads are temporarily disabled on this zero-cost pilot deployment because persistent object storage is not configured.',
        code: 'UPLOADS_DISABLED',
      });
      return;
    }
    upload.single('image')(req, res, (err: unknown) => {
      if (err) {
        const message = err instanceof Error ? err.message : 'Image upload failed.';
        res.status(400).json({ error: message });
        return;
      }
      if (!req.file) {
        res.status(400).json({ error: 'Please select an image file to upload.' });
        return;
      }
      const filename = path.basename(req.file.filename);
      const resolved = path.resolve(UPLOADS_DIR, filename);
      if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid upload destination.' });
        return;
      }
      if (!matchesFileMagicBytes(resolved, req.file.mimetype)) {
        try { fs.unlinkSync(resolved); } catch { /* ignore */ }
        res.status(400).json({ error: 'Uploaded file contents do not match declared image format.' });
        return;
      }
      res.status(201).json({
        url: `/uploads/${filename}`,
        filename,
        size: req.file.size,
        mimeType: req.file.mimetype,
      });
    });
  },
);

// Public customer review photo/video upload endpoint (rate-limited + strict MIME, magic-byte & path guards)
app.post('/api/reviews/upload', (req: Request, res: Response) => {
  if (areFileUploadsDisabled()) {
    res.status(503).json({
      error: 'Review media uploads are temporarily disabled on this zero-cost pilot deployment because persistent object storage is not configured.',
      code: 'UPLOADS_DISABLED',
    });
    return;
  }
  const clientIp = getRequestClientIp(req);
  const now = Date.now();
  if (now >= reviewUploadGlobalBucket.resetAt) {
    reviewUploadGlobalBucket = { count: 0, resetAt: now + 60 * 60 * 1000 };
  }
  if (reviewUploadGlobalBucket.count >= 60) {
    res.status(429).json({ error: 'Review upload capacity reached temporarily. Please try again later.' });
    return;
  }
  const bucket = reviewUploadBuckets.get(clientIp);
  if (bucket && bucket.resetAt > now && bucket.count >= 5) {
    res.status(429).json({ error: 'Too many review uploads. Please wait a few minutes and try again.' });
    return;
  }
  if (!bucket || bucket.resetAt <= now) {
    reviewUploadBuckets.set(clientIp, { count: 1, resetAt: now + 15 * 60 * 1000 });
  } else {
    bucket.count += 1;
  }
  reviewUploadGlobalBucket.count += 1;

  reviewMediaUpload.single('media')(req, res, (err: unknown) => {
    if (err) {
      const message = err instanceof Error ? err.message : 'Media upload failed.';
      res.status(400).json({ error: message });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'Please select an image or video file to upload.' });
      return;
    }
    const filename = path.basename(req.file.filename);
    const resolved = path.resolve(REVIEW_UPLOADS_DIR, filename);
    if (!resolved.startsWith(REVIEW_UPLOADS_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid upload destination.' });
      return;
    }
    if (!matchesFileMagicBytes(resolved, req.file.mimetype)) {
      try { fs.unlinkSync(resolved); } catch { /* ignore */ }
      res.status(400).json({ error: 'Uploaded file contents do not match declared media format.' });
      return;
    }
    res.status(201).json({
      url: `/uploads/reviews/${filename}`,
      type: req.file.mimetype.startsWith('video/') ? 'video' : 'image',
      filename,
      size: req.file.size,
      mimeType: req.file.mimetype,
    });
  });
});

// Serve uploaded images safely
app.use('/uploads', express.static(UPLOADS_DIR, { dotfiles: 'deny', index: false }));

// Global error handler for API routes
app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error('API error:', err);
  res.status(500).json({ error: 'An unexpected server error occurred.' });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (isProd) {
    const distDir = path.resolve(process.cwd(), 'dist');
    const distIndexPath = path.join(distDir, 'index.html');
    if (fs.existsSync(distIndexPath)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(distIndexPath);
      });
    } else {
      console.log('Frontend dist/index.html not found; running in API-only mode.');
      app.get('/', (_req, res) => {
        res.status(200).json({
          service: 'avezqario-api',
          status: 'ok',
          mode: 'api-only',
          health: '/api/health',
        });
      });
      app.use((_req, res) => {
        res.status(404).json({ error: 'Not found' });
      });
    }
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const server = app.listen(PORT, HOST, () => {
    console.log(`AVEZQARIO server listening on http://${HOST}:${PORT}`);
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}. Closing AVEZQARIO server gracefully...`);
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => {
      process.exit(1);
    }, 10_000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((error) => {
  console.error('Failed to start AVEZQARIO server:', error);
  process.exit(1);
});
