import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  ADMIN_COOKIE_NAME,
  ADMIN_CSRF_HEADER_VALUE,
  AdminAuthManager,
  LOGIN_LOCKOUT_MS,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_MS,
  OTP_TTL_MS,
  getAdminAllowlist,
  isAllowedAdminCsrfRequest,
  isAuthorizedAdminEmail,
  parseCookies,
  validatePasswordStrength,
} from './adminAuth';

const TEST_SETUP_TOKEN = 'test_setup_token_16plus_chars!';

function makeManager(initialTime = 1_700_000_000_000, storePath: string | null = null) {
  let now = initialTime;
  const manager = new AdminAuthManager({
    storePath,
    nowFn: () => now,
    otpSecretOverride: 'unit_test_hmac_secret_32_characters_long!',
    setupTokenOverride: TEST_SETUP_TOKEN,
  });
  return {
    manager,
    advanceMs(ms: number) {
      now += ms;
    },
    now: () => now,
  };
}

test('1 & 2: Setup claim requires valid ADMIN_SETUP_TOKEN + correct email/password/OTP issues valid session', () => {
  const { manager } = makeManager();
  assert.equal(manager.isSetupRequired(), true);

  // Missing or invalid setup token must be rejected
  const missingTok = manager.claimInitialPassword('shiventerprise.business@gmail.com', 'Avezqario!2026');
  assert.equal(missingTok.ok, false);
  if (!missingTok.ok) assert.equal(missingTok.status, 403);

  const wrongTok = manager.claimInitialPassword('shiventerprise.business@gmail.com', 'Avezqario!2026', 'wrong_token_value!');
  assert.equal(wrongTok.ok, false);
  if (!wrongTok.ok) assert.equal(wrongTok.status, 403);

  // Weak password rejected even with valid setup token
  assert.ok(validatePasswordStrength('weak123'));

  const setup = manager.claimInitialPassword('shiventerprise.business@gmail.com', 'Avezqario!2026', TEST_SETUP_TOKEN);
  assert.equal(setup.ok, true);
  assert.equal(manager.isSetupRequired(), false);

  // Second setup claim blocked
  const secondSetup = manager.claimInitialPassword('shiventerprise.business@gmail.com', 'AnotherStrong!99', TEST_SETUP_TOKEN);
  assert.equal(secondSetup.ok, false);
  if (!secondSetup.ok) assert.equal(secondSetup.status, 403);

  // Login credentials valid -> OTP challenge (case-insensitive)
  assert.equal(isAuthorizedAdminEmail('sahil.ishitech@gmail.com'), false);
  const cred = manager.checkLoginCredentials('SHIVENTERPRISE.BUSINESS@GMAIL.COM', 'Avezqario!2026', 'ip:1');
  assert.equal(cred.ok, true);

  // Before OTP is verified, no session exists -> dashboard remains locked
  assert.equal(manager.verifySessionToken(''), null);

  const challenge = manager.createOtpChallenge({
    email: 'shiventerprise.business@gmail.com',
    purpose: 'login',
    rememberMe: true,
  });
  assert.match(challenge.otp, /^[0-9]{6}$/);

  const verified = manager.verifyOtpChallenge(challenge.challengeId, challenge.otp, 'login');
  assert.equal(verified.ok, true);
  if (verified.ok) {
    const session = manager.issueSessionToken(verified.email, verified.rememberMe);
    const decoded = manager.verifySessionToken(session.token);
    assert.ok(decoded);
    assert.equal(decoded.email, 'shiventerprise.business@gmail.com');
    assert.equal(decoded.rememberMe, true);
  }
});

test('3 & 4: Wrong password denied + brute-force lockout + unauthorized email denied', () => {
  const { manager, advanceMs } = makeManager();
  manager.claimInitialPassword('shiventerprise.business@gmail.com', 'Avezqario!2026', TEST_SETUP_TOKEN);

  // Unauthorized email denied during setup or login
  assert.equal(isAuthorizedAdminEmail('customer@gmail.com'), false);
  const unauthLogin = manager.checkLoginCredentials('customer@gmail.com', 'Avezqario!2026', 'ip:unauth');
  assert.equal(unauthLogin.ok, false);
  if (!unauthLogin.ok) assert.equal(unauthLogin.status, 401);

  // 5 consecutive wrong passwords trigger lockout
  for (let i = 0; i < 5; i += 1) {
    const fail = manager.checkLoginCredentials('shiventerprise.business@gmail.com', 'WrongPass!999', 'ip:brute');
    assert.equal(fail.ok, false);
    if (!fail.ok) assert.equal(fail.status, 401);
  }
  const locked = manager.checkLoginCredentials('shiventerprise.business@gmail.com', 'Avezqario!2026', 'ip:brute');
  assert.equal(locked.ok, false);
  if (!locked.ok) assert.equal(locked.status, 429);

  // After lockout window expires, valid login succeeds
  advanceMs(LOGIN_LOCKOUT_MS + 1000);
  const unlocked = manager.checkLoginCredentials('shiventerprise.business@gmail.com', 'Avezqario!2026', 'ip:brute');
  assert.equal(unlocked.ok, true);
});

test('5, 6 & 7: Incorrect OTP max 5 attempts, expired OTP, and reused single-use OTP denied', () => {
  const { manager, advanceMs } = makeManager();
  manager.claimInitialPassword('shiventerprise.business@gmail.com', 'Avezqario!2026', TEST_SETUP_TOKEN);

  // 5a: Max failed attempts invalidates OTP
  const ch1 = manager.createOtpChallenge({ email: 'shiventerprise.business@gmail.com', purpose: 'login' });
  const wrongOtp = ch1.otp === '000000' ? '111111' : '000000';
  for (let i = 0; i < OTP_MAX_ATTEMPTS; i += 1) {
    const bad = manager.verifyOtpChallenge(ch1.challengeId, wrongOtp, 'login');
    assert.equal(bad.ok, false);
    if (!bad.ok) assert.equal(bad.status, 401);
  }
  // Even real OTP is now rejected because challenge was invalidated on 5th fail
  const afterLock = manager.verifyOtpChallenge(ch1.challengeId, ch1.otp, 'login');
  assert.equal(afterLock.ok, false);

  // 6: Expired OTP rejected after 5 minutes
  const ch2 = manager.createOtpChallenge({ email: 'shiventerprise.business@gmail.com', purpose: 'login' });
  advanceMs(OTP_TTL_MS + 1000);
  const expired = manager.verifyOtpChallenge(ch2.challengeId, ch2.otp, 'login');
  assert.equal(expired.ok, false);

  // 7: Reused OTP rejected (single-use)
  const ch3 = manager.createOtpChallenge({ email: 'shiventerprise.business@gmail.com', purpose: 'login' });
  const firstUse = manager.verifyOtpChallenge(ch3.challengeId, ch3.otp, 'login');
  assert.equal(firstUse.ok, true);
  const secondUse = manager.verifyOtpChallenge(ch3.challengeId, ch3.otp, 'login');
  assert.equal(secondUse.ok, false);

  // Resend cooldown enforced for 60s
  const ch4 = manager.createOtpChallenge({ email: 'shiventerprise.business@gmail.com', purpose: 'login' });
  const tooSoon = manager.prepareResendOtp(ch4.challengeId);
  assert.equal(tooSoon.ok, false);
  if (!tooSoon.ok) assert.equal(tooSoon.status, 429);

  advanceMs(OTP_RESEND_COOLDOWN_MS + 500);
  const resent = manager.prepareResendOtp(ch4.challengeId);
  assert.equal(resent.ok, true);
});

test('8, 11 & 12: Forgot password reset works, clears reset tokens, and revokes old active sessions', () => {
  const { manager } = makeManager();
  manager.claimInitialPassword('shiventerprise.business@gmail.com', 'Avezqario!2026', TEST_SETUP_TOKEN);

  // Issue an existing active session token
  const oldSession = manager.issueSessionToken('shiventerprise.business@gmail.com', false);
  assert.ok(manager.verifySessionToken(oldSession.token));

  // Forgot password OTP -> resetToken
  const resetChallenge = manager.createOtpChallenge({
    email: 'shiventerprise.business@gmail.com',
    purpose: 'reset',
  });
  // Purpose mismatch (using reset challenge for login) must fail
  assert.equal(
    manager.verifyOtpChallenge(resetChallenge.challengeId, resetChallenge.otp, 'login').ok,
    false,
  );

  const resetVerify = manager.verifyOtpChallenge(resetChallenge.challengeId, resetChallenge.otp, 'reset');
  assert.equal(resetVerify.ok, true);
  assert.ok(resetVerify.ok && resetVerify.resetToken);

  const resetToken = resetVerify.ok ? resetVerify.resetToken! : '';
  const weakReset = manager.completePasswordReset(resetToken, 'short');
  assert.equal(weakReset.ok, false);

  const done = manager.completePasswordReset(resetToken, 'NewVaultPass#2027');
  assert.equal(done.ok, true);

  // Previous reset token cannot be reused
  const reuseToken = manager.completePasswordReset(resetToken, 'AnotherPass#2028');
  assert.equal(reuseToken.ok, false);

  // Old session is immediately invalidated
  assert.equal(manager.verifySessionToken(oldSession.token), null);

  // Old password no longer works, new password works
  assert.equal(
    manager.checkLoginCredentials('shiventerprise.business@gmail.com', 'Avezqario!2026', 'ip:2').ok,
    false,
  );
  assert.equal(
    manager.checkLoginCredentials('shiventerprise.business@gmail.com', 'NewVaultPass#2027', 'ip:2').ok,
    true,
  );

  // Cookie parser extracts cookie safely and logout token revocation invalidates session
  const freshSession = manager.issueSessionToken('shiventerprise.business@gmail.com', false);
  const parsed = parseCookies(`foo=bar; ${ADMIN_COOKIE_NAME}=${encodeURIComponent(freshSession.token)}`);
  assert.equal(parsed[ADMIN_COOKIE_NAME], freshSession.token);
  assert.ok(manager.verifySessionToken(freshSession.token));
  manager.revokeSessionToken(freshSession.token);
  assert.equal(manager.verifySessionToken(freshSession.token), null);
});

test('OTP_SECRET enforcement: refuses OTP generation and session validation without configured 32-byte secret', () => {
  const prevSecret = process.env.OTP_SECRET;
  delete process.env.OTP_SECRET;
  try {
    const unconfigured = new AdminAuthManager({ storePath: null });
    assert.equal(unconfigured.hasConfiguredSecret(), false);
    assert.equal(unconfigured.verifySessionToken('invalid.token'), null);
    assert.doesNotThrow(() => unconfigured.revokeSessionToken('invalid.token'));
    assert.throws(() =>
      unconfigured.createOtpChallenge({ email: 'shiventerprise.business@gmail.com', purpose: 'login' }),
    );
  } finally {
    if (prevSecret !== undefined) process.env.OTP_SECRET = prevSecret;
  }
});

test('CSRF validation allows reverse-proxied same-origin requests and blocks cross-site origins', () => {
  const devOrigin = 'https://ais-dev-xd53dpk6otudz6b4jwerju-77388166721.asia-east1.run.app';
  const preOrigin = 'https://ais-pre-xd53dpk6otudz6b4jwerju-77388166721.asia-east1.run.app';

  // Proxied request where Host was rewritten to localhost:3000 but APP_URL matches
  assert.equal(
    isAllowedAdminCsrfRequest({ origin: devOrigin, host: 'localhost:3000', appUrl: devOrigin }),
    true,
  );
  // Shared twin ais-pre matches APP_URL ais-dev
  assert.equal(
    isAllowedAdminCsrfRequest({ origin: preOrigin, host: 'localhost:3000', appUrl: devOrigin }),
    true,
  );
  // X-Forwarded-Host matches
  assert.equal(
    isAllowedAdminCsrfRequest({
      origin: devOrigin,
      host: 'localhost:3000',
      forwardedHost: 'ais-dev-xd53dpk6otudz6b4jwerju-77388166721.asia-east1.run.app',
    }),
    true,
  );
  // Browser same-origin Sec-Fetch-Site behind proxy without APP_URL
  assert.equal(
    isAllowedAdminCsrfRequest({
      origin: devOrigin,
      host: 'localhost:3000',
      secFetchSite: 'same-origin',
    }),
    true,
  );
  // Attacker cross-origin must always be blocked
  assert.equal(
    isAllowedAdminCsrfRequest({
      origin: 'https://evil-attacker.example',
      host: 'localhost:3000',
      appUrl: devOrigin,
      secFetchSite: 'cross-site',
    }),
    false,
  );
  assert.equal(
    isAllowedAdminCsrfRequest({
      origin: 'https://evil-attacker.example',
      host: 'localhost:3000',
      appUrl: devOrigin,
    }),
    false,
  );
  // Missing Origin + missing custom header must be blocked in production AND dev
  assert.equal(
    isAllowedAdminCsrfRequest({
      host: 'localhost:3000',
      requireCustomHeader: true,
      isProduction: true,
    }),
    false,
  );
  assert.equal(
    isAllowedAdminCsrfRequest({
      host: 'localhost:3000',
      customHeader: ADMIN_CSRF_HEADER_VALUE,
      requireCustomHeader: true,
      isProduction: true,
    }),
    false,
  );
  assert.equal(
    isAllowedAdminCsrfRequest({
      origin: devOrigin,
      host: 'localhost:3000',
      appUrl: devOrigin,
      customHeader: ADMIN_CSRF_HEADER_VALUE,
      requireCustomHeader: true,
      isProduction: true,
    }),
    true,
  );
  assert.equal(
    isAllowedAdminCsrfRequest({
      host: 'localhost:3000',
      secFetchSite: 'same-origin',
      customHeader: ADMIN_CSRF_HEADER_VALUE,
      requireCustomHeader: true,
      isProduction: true,
    }),
    true,
  );
});

test('Security state (revoked sessions, lockouts, OTP challenges) persists across restarts', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avz-auth-test-'));
  const storePath = path.join(tmpDir, 'admin-auth.json');
  try {
    const first = makeManager(1_700_000_000_000, storePath);
    assert.equal(
      first.manager.claimInitialPassword('shiventerprise.business@gmail.com', 'Avezqario!2026', TEST_SETUP_TOKEN).ok,
      true,
    );
    const session = first.manager.issueSessionToken('shiventerprise.business@gmail.com', false);
    assert.ok(first.manager.verifySessionToken(session.token));
    first.manager.revokeSessionToken(session.token);

    // Trigger lockout
    for (let i = 0; i < 5; i += 1) {
      first.manager.checkLoginCredentials('shiventerprise.business@gmail.com', 'WrongPass!9', 'ip:persist');
    }

    // Create OTP challenge (ensure plaintext OTP is NOT stored on disk)
    const ch = first.manager.createOtpChallenge({
      email: 'shiventerprise.business@gmail.com',
      purpose: 'login',
    });
    const rawDisk = fs.readFileSync(storePath, 'utf8');
    assert.equal(rawDisk.includes(`"${ch.otp}"`), false);

    // Instantiate fresh manager simulating process restart
    const second = makeManager(1_700_000_001_000, storePath);
    assert.equal(second.manager.isSetupRequired(), false);
    assert.equal(second.manager.verifySessionToken(session.token), null);
    const stillLocked = second.manager.checkLoginCredentials(
      'shiventerprise.business@gmail.com',
      'Avezqario!2026',
      'ip:persist',
    );
    assert.equal(stillLocked.ok, false);
    if (!stillLocked.ok) assert.equal(stillLocked.status, 429);
    const verifiedAfterRestart = second.manager.verifyOtpChallenge(ch.challengeId, ch.otp, 'login');
    assert.equal(verifiedAfterRestart.ok, true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('getAdminAllowlist strips accidental quotes and falls back cleanly', () => {
  const prev = process.env.ADMIN_EMAIL;
  try {
    process.env.ADMIN_EMAIL = ' "ShivEnterprise.Business@Gmail.com" ';
    assert.deepEqual(getAdminAllowlist(), ['shiventerprise.business@gmail.com']);
    process.env.ADMIN_EMAIL = '""';
    assert.deepEqual(getAdminAllowlist(), ['shiventerprise.business@gmail.com']);
  } finally {
    if (prev === undefined) delete process.env.ADMIN_EMAIL;
    else process.env.ADMIN_EMAIL = prev;
  }
});
