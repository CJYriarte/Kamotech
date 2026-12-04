/*
  settings.js
  All the RULES and LIMITS of the server are here, so they are easy
  to find and change. There are no secrets here (secrets are in .env).
*/


/*
  ---------- ROLES ----------
  The system has only three roles: customer, csr, admin.
  "Staff" means csr and admin.
*/
export const STAFF_ROLES = ['csr', 'admin'];

// Only the admin can manage staff accounts.
export const ADMIN_ONLY = ['admin'];

// CSR and admin can edit packages (so they can use AI Polish).
export const PACKAGE_EDITORS = ['csr', 'admin'];


/*
  ---------- CORS ----------
  These are the websites that are allowed to call our server.
  They come from CLIENT_URL in .env. If it is empty, only localhost:3000 is allowed.
*/
const clientUrlText = process.env.CLIENT_URL || 'http://localhost:3000';

export const ALLOWED_ORIGINS = clientUrlText
  .split(',')
  .map(function (url) {
    return url.trim();
  })
  .filter(function (url) {
    return url.length > 0;
  });


/*
  ---------- WHO CAN USE AI CHAT AND FIND MY TRIP ----------
  true  = login is required (this is the default, as in the security docs)
  false = guests are allowed too, but with a stricter limit
*/
export const AI_REQUIRE_LOGIN = process.env.AI_REQUIRE_LOGIN !== 'false';


// ---------- PASSWORD RULES ----------
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 72; // hashing accepts 72 characters at most


/*
  ---------- LOGIN LOCKOUT (UC-1.1) ----------
  After LOGIN_MAX_ATTEMPTS wrong passwords in a row, the account is
  locked for LOGIN_LOCK_MINUTES. The counter starts again after a
  correct password, or after the lock time is over.
*/
export const LOGIN_MAX_ATTEMPTS = 5;
export const LOGIN_LOCK_MINUTES = 15;

/* A login password longer than this is refused before we ask Supabase */
export const MAX_LOGIN_PASSWORD_LENGTH = 200;


// ---------- SIZE OF INPUTS ----------
export const MAX_AI_TEXT_LENGTH = 1000;      // chat at find my trip
export const MAX_DESCRIPTION_LENGTH = 5000;  // AI Polish description
export const MAX_SHORT_TEXT_LENGTH = 200;    // title, destination, name

export const MAX_JSON_BODY = '100kb';        // normal request
export const MAX_IMAGE_JSON_BODY = '10mb';   // only for image upload

// Images allowed in "Fill from Image" (same as the package-images bucket)
export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB


/*
  ---------- RATE LIMITS ----------
  windowMinutes = how long the counting lasts
  max = how many requests are allowed inside the window
*/
export const LIMITS = {
  global:    { windowMinutes: 15, max: 300 },  // all requests, for each IP
  aiUser:    { windowMinutes: 10, max: 15 },   // SkyBot / Find My Trip, for each user
  aiGuest:   { windowMinutes: 10, max: 5 },    // when AI_REQUIRE_LOGIN=false, for each IP
  staffAi:   { windowMinutes: 10, max: 20 },   // AI Polish / Fill from Image
  staffAdmin:{ windowMinutes: 10, max: 40 },   // Manage Staff
  password:  { windowMinutes: 15, max: 10 },   // changing the password
  login:     { windowMinutes: 15, max: 50 },   // wrong logins only, each IP (see loginLimiter)
};
