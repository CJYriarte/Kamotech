// =====================================================================
// validators.js
// Maliliit na function na tumitingin kung tama ang pinadalang data.
// Lahat ay plain function para madaling basahin.
// Ang mga ito ay bumabalik ng true/false (o mensahe ng problema).
// =====================================================================

import { PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH } from '../config/settings.js';


// Text ba talaga ito? (hindi object, hindi array, hindi number)
export function isText(value) {
  return typeof value === 'string';
}


// Text na may laman at hindi lalampas sa max na length
export function isTextWithin(value, maxLength) {
  if (!isText(value)) {
    return false;
  }

  const trimmed = value.trim();

  if (trimmed.length === 0) {
    return false;
  }

  if (trimmed.length > maxLength) {
    return false;
  }

  return true;
}


// Optional text: pedeng walang laman, pero kung meron, dapat text at hindi masyadong mahaba
export function isOptionalTextWithin(value, maxLength) {
  if (value === undefined || value === null || value === '') {
    return true;
  }

  if (!isText(value)) {
    return false;
  }

  return value.trim().length <= maxLength;
}


// Simpleng check ng email: may laman, may @, may dot sa dulo
export function isValidEmail(value) {
  if (!isText(value)) {
    return false;
  }

  const email = value.trim();

  if (email.length > 254) {
    return false;
  }

  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailPattern.test(email);
}


// ID ng Supabase ay UUID. Tinitingnan natin ang hugis para hindi tayo
// mag-query ng kung anu-anong text.
export function isUuid(value) {
  if (!isText(value)) {
    return false;
  }

  const uuidPattern = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
  return uuidPattern.test(value);
}


// Tinitingnan ang password. Bumabalik ng mensahe ng problema,
// o '' (walang laman) kung okay na ang password.
export function checkPasswordStrength(password) {
  if (!isText(password)) {
    return 'Password is required';
  }

  if (password.length < PASSWORD_MIN_LENGTH) {
    return 'Password must be at least ' + PASSWORD_MIN_LENGTH + ' characters';
  }

  if (password.length > PASSWORD_MAX_LENGTH) {
    return 'Password must be at most ' + PASSWORD_MAX_LENGTH + ' characters';
  }

  /*
    The rule: at least one lowercase letter, one uppercase letter and
    one number. This is the same rule as the website and Supabase.
  */
  if (!/[a-z]/.test(password)) {
    return 'Password must contain at least one lowercase letter';
  }

  if (!/[A-Z]/.test(password)) {
    return 'Password must contain at least one uppercase letter';
  }

  if (!/[0-9]/.test(password)) {
    return 'Password must contain at least one number';
  }

  return '';
}
