import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  CUSTOMER_OTP_MAX_ATTEMPTS,
  CUSTOMER_OTP_RESEND_COOLDOWN_MS,
  CUSTOMER_OTP_TTL_MS,
  CUSTOMER_SEND_RATE_LIMIT,
  CustomerOtpManager,
  buildCustomerOtpEmailContent,
  verifyCustomerPasswordScrypt,
} from './customerOtp';

function makeManager(initialTime = 1_700_000_000_000, storePath: string | null = null) {
  let now = initialTime;
  const manager = new CustomerOtpManager({
    storePath,
    nowFn: () => now,
    otpSecretOverride: 'customer_otp_test_secret_32_chars_min!',
  });
  return {
    manager,
    advanceMs(ms: number) {
      now += ms;
    },
  };
}

test('Customer OTP creation, scrypt password hashing, valid verification, and single-use replay rejection', () => {
  const { manager } = makeManager();
  const ch = manager.createChallenge({
    name: 'Aarav Mehta',
    email: 'AARAV@Example.com',
    password: 'StrongPassword1',
  });
  assert.match(ch.otp, /^[0-9]{6}$/);

  // C2: Incorrect password rejected even with valid OTP, without wasting the OTP challenge
  const badPw = manager.verifyChallenge(ch.challengeId, ch.otp, 'WrongPassword1');
  assert.equal(badPw.ok, false);
  if (!badPw.ok) assert.equal(badPw.status, 401);

  const ok = manager.verifyChallenge(ch.challengeId, ch.otp, 'StrongPassword1');
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.email, 'aarav@example.com');
    assert.equal(ok.name, 'Aarav Mehta');
    assert.equal(verifyCustomerPasswordScrypt('StrongPassword1', ok.passwordHash), true);
    assert.equal(verifyCustomerPasswordScrypt('WrongPassword1', ok.passwordHash), false);
  }

  // Reused OTP rejected
  const replay = manager.verifyChallenge(ch.challengeId, ch.otp, 'StrongPassword1');
  assert.equal(replay.ok, false);
  if (!replay.ok) assert.equal(replay.status, 401);
});

test('Customer OTP expiry, max attempts lockout, and resend cooldown work properly', () => {
  const { manager, advanceMs } = makeManager();

  // Max attempts lockout
  const ch1 = manager.createChallenge({ name: 'Test', email: 't1@example.com', password: 'Password1' });
  const wrong = ch1.otp === '000000' ? '111111' : '000000';
  for (let i = 0; i < CUSTOMER_OTP_MAX_ATTEMPTS; i += 1) {
    const res = manager.verifyChallenge(ch1.challengeId, wrong);
    assert.equal(res.ok, false);
  }
  assert.equal(manager.verifyChallenge(ch1.challengeId, ch1.otp).ok, false);

  // Expiry after 5 minutes
  const ch2 = manager.createChallenge({ name: 'Test', email: 't2@example.com', password: 'Password1' });
  advanceMs(CUSTOMER_OTP_TTL_MS + 1000);
  assert.equal(manager.verifyChallenge(ch2.challengeId, ch2.otp).ok, false);

  // Resend cooldown
  const ch3 = manager.createChallenge({ name: 'Test', email: 't3@example.com', password: 'Password1' });
  const earlyResend = manager.prepareResend(ch3.challengeId);
  assert.equal(earlyResend.ok, false);
  if (!earlyResend.ok) assert.equal(earlyResend.status, 429);

  advanceMs(CUSTOMER_OTP_RESEND_COOLDOWN_MS + 500);
  const allowedResend = manager.prepareResend(ch3.challengeId);
  assert.equal(allowedResend.ok, true);
});

test('Customer OTP rate limiting and restart persistence without storing plaintext OTP', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avz-cust-otp-'));
  const storePath = path.join(tmpDir, 'customer-otp.json');
  try {
    const first = makeManager(1_700_000_000_000, storePath);
    for (let i = 0; i < CUSTOMER_SEND_RATE_LIMIT; i += 1) {
      assert.equal(first.manager.checkSendRateLimit('ip:1').ok, true);
    }
    assert.equal(first.manager.checkSendRateLimit('ip:1').ok, false);

    const ch = first.manager.createChallenge({
      name: 'Riya',
      email: 'riya@example.com',
      password: 'Password1',
    });
    const rawDisk = fs.readFileSync(storePath, 'utf8');
    assert.equal(rawDisk.includes(`"${ch.otp}"`), false);

    const second = makeManager(1_700_000_001_000, storePath);
    assert.equal(second.manager.checkSendRateLimit('ip:1').ok, false);
    assert.equal(second.manager.verifyChallenge(ch.challengeId, ch.otp).ok, true);

    const emailHtml = buildCustomerOtpEmailContent({ name: 'Riya <script>', otp: '123456' });
    assert.equal(emailHtml.html.includes('<script>'), false);
    assert.equal(emailHtml.html.includes('123456'), true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
