// =====================================================================
// settings.js
// Dito nakalagay ang lahat ng RULES at LIMITS ng server para madaling
// hanapin at palitan. Walang secret dito (ang secret ay nasa .env).
// =====================================================================


// ---------- MGA ROLE ----------
// Tatlo lang ang role ng system: customer, csr, admin.
// Ang "staff" ay csr at admin.
export const STAFF_ROLES = ['csr', 'admin'];

// Admin lang ang pwedeng mag-manage ng staff accounts.
export const ADMIN_ONLY = ['admin'];

// Ang CSR at Admin ay pwedeng mag-edit ng packages (kaya pwede ang AI Polish).
export const PACKAGE_EDITORS = ['csr', 'admin'];


// ---------- CORS ----------
// Ito ang mga website na pinapayagang tumawag sa server natin.
// Galing sa CLIENT_URL sa .env. Kung wala, localhost:3000 lang.
const clientUrlText = process.env.CLIENT_URL || 'http://localhost:3000';

export const ALLOWED_ORIGINS = clientUrlText
  .split(',')
  .map(function (url) {
    return url.trim();
  })
  .filter(function (url) {
    return url.length > 0;
  });


// ---------- SINO ANG PWEDENG GUMAMIT NG AI CHAT AT FIND MY TRIP ----------
// true  = kailangan naka-login (ito ang default, ayon sa security docs)
// false = pwede pati guest, pero mas mahigpit ang limit nila
export const AI_REQUIRE_LOGIN = process.env.AI_REQUIRE_LOGIN !== 'false';


// ---------- PASSWORD RULES ----------
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 72; // hanggang 72 lang ang tinatanggap ng hashing


// ---------- LAKI NG MGA INPUT ----------
export const MAX_AI_TEXT_LENGTH = 1000;      // chat at find my trip
export const MAX_DESCRIPTION_LENGTH = 5000;  // AI Polish description
export const MAX_SHORT_TEXT_LENGTH = 200;    // title, destination, pangalan

export const MAX_JSON_BODY = '100kb';        // normal na request
export const MAX_IMAGE_JSON_BODY = '10mb';   // para lang sa upload ng image

// Image na pwede sa "Fill from Image" (pareho sa package-images bucket)
export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB


// ---------- RATE LIMITS ----------
// windowMinutes = gaano katagal ang bilangan
// max = ilang request lang ang pwede sa loob ng window
export const LIMITS = {
  global:    { windowMinutes: 15, max: 300 },  // lahat ng request, bawat IP
  aiUser:    { windowMinutes: 10, max: 15 },   // SkyBot / Find My Trip, bawat user
  aiGuest:   { windowMinutes: 10, max: 5 },    // kung AI_REQUIRE_LOGIN=false, bawat IP
  staffAi:   { windowMinutes: 10, max: 20 },   // AI Polish / Fill from Image
  staffAdmin:{ windowMinutes: 10, max: 40 },   // Manage Staff
  password:  { windowMinutes: 15, max: 10 },   // pagpalit ng password
};