import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getCustomerPasswordChecks,
  getFriendlyAuthError,
  isValidEmailAddress,
  normalizeEmailAddress,
  validateCustomerPasswordStrength,
  validateLoginInput,
  validateRegistrationInput,
} from './customerAuth';

test('normalizeEmailAddress and isValidEmailAddress validate emails strictly', () => {
  assert.equal(normalizeEmailAddress('  User@Example.COM '), 'user@example.com');
  assert.equal(isValidEmailAddress('customer@avezqario.com'), true);
  assert.equal(isValidEmailAddress('bad-email'), false);
  assert.equal(isValidEmailAddress('missing@tld'), false);
  assert.equal(isValidEmailAddress(''), false);
});

test('validateCustomerPasswordStrength enforces length and complexity', () => {
  assert.ok(validateCustomerPasswordStrength('short1A'));
  assert.ok(validateCustomerPasswordStrength('alllowercase123'));
  assert.ok(validateCustomerPasswordStrength('ALLUPPERCASE123'));
  assert.ok(validateCustomerPasswordStrength('NoNumbersHere'));
  assert.equal(validateCustomerPasswordStrength('StrongPass1'), null);

  const checks = getCustomerPasswordChecks('StrongPass1');
  assert.equal(checks.every((c) => c.met), true);
  const weakChecks = getCustomerPasswordChecks('abc');
  assert.equal(weakChecks.filter((c) => c.met).length, 1);
});

test('validateRegistrationInput validates name, email, password, and confirmation', () => {
  const ok = validateRegistrationInput({
    name: 'Aarav Mehta',
    email: 'aarav@example.com',
    password: 'Password123',
    confirmPassword: 'Password123',
  });
  assert.deepEqual(ok, {
    name: undefined,
    email: undefined,
    password: undefined,
    confirmPassword: undefined,
  });

  const bad = validateRegistrationInput({
    name: 'A',
    email: 'not-an-email',
    password: 'weak',
    confirmPassword: 'different',
  });
  assert.ok(bad.name);
  assert.ok(bad.email);
  assert.ok(bad.password);
  assert.ok(bad.confirmPassword);
});

test('validateLoginInput validates required fields', () => {
  const bad = validateLoginInput({ email: 'bad', password: '' });
  assert.ok(bad.email);
  assert.ok(bad.password);

  const ok = validateLoginInput({ email: 'user@example.com', password: 'secret' });
  assert.equal(ok.email, undefined);
  assert.equal(ok.password, undefined);
});

test('getFriendlyAuthError maps Firebase auth errors cleanly without exposing internals', () => {
  const dup = getFriendlyAuthError({ code: 'auth/email-already-in-use' });
  assert.equal(dup.suggestPasswordSignIn, true);
  assert.match(dup.message, /already exists/i);

  const invalid = getFriendlyAuthError({ code: 'auth/invalid-credential' });
  assert.match(invalid.message, /Invalid email address or password/i);

  const weak = getFriendlyAuthError({ code: 'auth/weak-password' });
  assert.match(weak.message, /too weak/i);

  const popupBlocked = getFriendlyAuthError({ code: 'auth/popup-blocked' });
  assert.equal(popupBlocked.isPopupBlocked, true);
  assert.equal(popupBlocked.suggestRedirect, true);

  const popupClosed = getFriendlyAuthError({ code: 'auth/popup-closed-by-user' });
  assert.equal(popupClosed.isPopupClosed, true);

  const unauthDomain = getFriendlyAuthError({ code: 'auth/unauthorized-domain' }, 'app.test');
  assert.equal(unauthDomain.isUnauthorizedDomain, true);
  assert.match(unauthDomain.message, /app\.test/);

  const conflict = getFriendlyAuthError({ code: 'auth/account-exists-with-different-credential' });
  assert.equal(conflict.suggestPasswordSignIn, true);
  assert.match(conflict.message, /different sign-in method/i);

  const disabled = getFriendlyAuthError({ code: 'auth/operation-not-allowed' });
  assert.match(disabled.message, /not enabled/i);

  const net = getFriendlyAuthError({ code: 'auth/network-request-failed' });
  assert.match(net.message, /Network error/i);
});
