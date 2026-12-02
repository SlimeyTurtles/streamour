import { describe, expect, it } from 'vitest';
import { displayNameError, emailError, normalizeUsername, passwordError, usernameError } from './account-rules';

describe('usernameError', () => {
  it('accepts ordinary handles', () => {
    for (const name of ['avinh', 'a_b', 'user123', 'x'.repeat(20)]) {
      expect(usernameError(name)).toBeNull();
    }
  });

  it('rejects bad lengths, characters and leading digits', () => {
    for (const name of ['ab', 'x'.repeat(21), 'has space', 'dash-ed', 'émile', '1abc', '_abc', '']) {
      expect(usernameError(name)).not.toBeNull();
    }
  });

  it('rejects reserved names', () => {
    expect(usernameError('admin')).not.toBeNull();
    expect(usernameError('guest')).not.toBeNull();
  });

  it('is checked after normalizing', () => {
    expect(usernameError(normalizeUsername('  Avinh '))).toBeNull();
  });
});

describe('emailError', () => {
  it('accepts plausible addresses and rejects the rest', () => {
    expect(emailError('a@b.co')).toBeNull();
    expect(emailError('nope')).not.toBeNull();
    expect(emailError('a b@c.com')).not.toBeNull();
    expect(emailError('a@b')).not.toBeNull();
  });
});

describe('passwordError', () => {
  it('requires 8 characters', () => {
    expect(passwordError('1234567')).not.toBeNull();
    expect(passwordError('12345678')).toBeNull();
  });
});

describe('displayNameError', () => {
  it('requires 1 to 40 characters', () => {
    expect(displayNameError('')).not.toBeNull();
    expect(displayNameError('A')).toBeNull();
    expect(displayNameError('x'.repeat(41))).not.toBeNull();
  });
});
