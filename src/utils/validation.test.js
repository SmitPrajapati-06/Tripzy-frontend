import { describe, expect, it } from 'vitest';
import { passwordScore, validateConfirm, validateEmail, validateFullName, validatePassword } from './validation';

describe('validation', () => {
  it('validates emails', () => {
    expect(validateEmail('')).toBe('Email is required');
    expect(validateEmail('nope')).toBe('Enter a valid email address');
    expect(validateEmail('a@b.co')).toBeNull();
  });

  it('enforces the password policy like the backend', () => {
    expect(validatePassword('')).toBe('Password is required');
    expect(validatePassword('short')).toMatch(/at least 8 characters/);
    expect(validatePassword('alllowercase1!')).toMatch(/uppercase/);
    expect(validatePassword('Sup3r$ecret!')).toBeNull();
    expect(passwordScore('Sup3r$ecret!')).toBe(5);
    expect(passwordScore('abc')).toBe(1);
  });

  it('checks confirmation and names', () => {
    expect(validateConfirm('a', '')).toBe('Please confirm your password');
    expect(validateConfirm('a', 'b')).toBe('Passwords do not match');
    expect(validateConfirm('a', 'a')).toBeNull();
    expect(validateFullName(' ')).toBe('Full name is required');
    expect(validateFullName('A')).toMatch(/at least 2/);
    expect(validateFullName('123')).toBe('Name must contain letters');
    expect(validateFullName('  Zoë   Ng ')).toBeNull();
  });
});
