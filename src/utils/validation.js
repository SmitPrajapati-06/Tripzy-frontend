// Mirrors backend/app/core/validation.py. The backend remains the authority.
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;
export const NAME_MIN_LENGTH = 2;
export const NAME_MAX_LENGTH = 80;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const PASSWORD_RULES = [
  { id: 'length', label: `At least ${PASSWORD_MIN_LENGTH} characters`, test: (v) => v.length >= PASSWORD_MIN_LENGTH },
  { id: 'lower', label: 'A lowercase letter', test: (v) => /[a-z]/.test(v) },
  { id: 'upper', label: 'An uppercase letter', test: (v) => /[A-Z]/.test(v) },
  { id: 'number', label: 'A number', test: (v) => /\d/.test(v) },
  { id: 'special', label: 'A special character', test: (v) => /[^A-Za-z0-9]/.test(v) },
];

export function passwordScore(value = '') {
  return PASSWORD_RULES.filter((rule) => rule.test(value)).length;
}

export function validateEmail(value = '') {
  const email = value.trim();
  if (!email) return 'Email is required';
  if (email.length > 254 || !EMAIL_RE.test(email)) return 'Enter a valid email address';
  return null;
}

export function validatePassword(value = '') {
  if (!value) return 'Password is required';
  if (value.length > PASSWORD_MAX_LENGTH) return `Password must be at most ${PASSWORD_MAX_LENGTH} characters`;
  const missing = PASSWORD_RULES.filter((rule) => !rule.test(value));
  if (missing.length) return 'Password must contain ' + missing.map((r) => r.label.toLowerCase()).join(', ');
  return null;
}

export function validateConfirm(password, confirm) {
  if (!confirm) return 'Please confirm your password';
  if (password !== confirm) return 'Passwords do not match';
  return null;
}

export function validateFullName(value = '') {
  const name = value.trim().replace(/\s+/g, ' ');
  if (!name) return 'Full name is required';
  if (name.length < NAME_MIN_LENGTH) return `Name must be at least ${NAME_MIN_LENGTH} characters`;
  if (name.length > NAME_MAX_LENGTH) return `Name must be at most ${NAME_MAX_LENGTH} characters`;
  if (!/\p{L}/u.test(name)) return 'Name must contain letters';
  return null;
}

export function required(label) {
  return (value = '') => (value ? null : `${label} is required`);
}
