'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  generateSecretHex,
  generateSixDigitOtp,
  hashOtp,
  hashPassword,
  hashResetToken,
  isAuthorizedAdminEmail,
  signSessionToken,
  validatePasswordStrength,
  validateSecret,
  verifyHashedOtp,
  verifyPasswordHash,
  verifySessionToken,
} = require('./otpService');

test('generateSecretHex generates 32-byte cryptographically random secret', () => {
  const s1 = generateSecretHex();
  const s2 = generateSecretHex();
  assert.equal(s1.length, 64);
  assert.notEqual(s1, s2);
  assert.equal(validateSecret(s1), s1);
  assert.throws(() => validateSecret('too-short'));
});

test('OTP generation & HMAC hashing with OTP_SECRET verifies accurately and prevents tampering', () => {
  const secret = generateSecretHex();
  const otp = generateSixDigitOtp();
  assert.match(otp, /^[0-9]{6}$/);

  const challengeId = 'otp_test_123';
  const email = 'shiventerprise.business@gmail.com';
  const hashed = hashOtp({ otp, challengeId, email, purpose: 'login', secret });

  assert.equal(hashed.includes(otp), false);
  assert.equal(
    verifyHashedOtp({ otp, challengeId, email, purpose: 'login', expectedHash: hashed, secret }),
    true,
  );
  // Purpose mismatch or wrong email fails
  assert.equal(
    verifyHashedOtp({ otp, challengeId, email, purpose: 'reset', expectedHash: hashed, secret }),
    false,
  );
  assert.equal(
    verifyHashedOtp({
      otp,
      challengeId,
      email: 'other@gmail.com',
      purpose: 'login',
      expectedHash: hashed,
      secret,
    }),
    false,
  );
});

test('Admin allowlist, scrypt password hashing, reset token hash, and session version revocation', () => {
  const secret = generateSecretHex();
  assert.equal(isAuthorizedAdminEmail('SHIVENTERPRISE.BUSINESS@GMAIL.COM'), true);
  assert.equal(isAuthorizedAdminEmail('customer@gmail.com'), false);

  assert.ok(validatePasswordStrength('weak'));
  assert.equal(validatePasswordStrength('Avezqario!2026'), null);

  const pwHash = hashPassword('Avezqario!2026');
  assert.equal(verifyPasswordHash('Avezqario!2026', pwHash), true);
  assert.equal(verifyPasswordHash('WrongPass!2026', pwHash), false);

  const resetHash = hashResetToken('rst_abc123', secret);
  assert.equal(resetHash.length, 64);

  const now = Date.now();
  const tok = signSessionToken(
    { email: 'shiventerprise.business@gmail.com', v: 1, iat: now, exp: now + 60_000, rememberMe: false },
    secret,
  );
  assert.ok(verifySessionToken(tok, 1, secret, now));
  // Session version bump after password reset invalidates old session immediately
  assert.equal(verifySessionToken(tok, 2, secret, now), null);
});
