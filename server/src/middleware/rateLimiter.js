// =====================================================================
// rateLimiter.js
// Nililimitahan kung ilang beses pwedeng tumawag ang isang tao sa loob
// ng ilang minuto. Pangharang ito sa:
//   - pag-ubos ng AI quota (bawat tawag sa Gemini ay may limit/gastos)
//   - pag-guess ng password o pag-spam sa server
// Kapag lumampas: HTTP 429 "Too many requests".
// Ang mga numero ay nasa config/settings.js (LIMITS).
// =====================================================================

import rateLimit from 'express-rate-limit';
import { LIMITS } from '../config/settings.js';


// Ginagawa ng function na ito ang limiter mula sa isang rule.
// keyFunction = paano natin kikilalanin ang tao (user id o IP).
// Kung walang keyFunction, IP address ang gagamitin.
function makeLimiter(rule, message, keyFunction) {
  const options = {
    windowMs: rule.windowMinutes * 60 * 1000,
    limit: rule.max,
    standardHeaders: true,   // ipinapadala ang RateLimit-* headers
    legacyHeaders: false,
    message: { error: message },
  };

  if (keyFunction) {
    options.keyGenerator = keyFunction;
  }

  return rateLimit(options);
}


// Kukunin ang user id (para bawat tao ang bilang, hindi bawat IP)
function keyByUserId(req) {
  return 'user:' + req.user.id;
}


// ---------- Ang mga limiter ----------

// Lahat ng request, bawat IP
export const globalLimiter = makeLimiter(
  LIMITS.global,
  'Too many requests. Please slow down and try again later.'
);

// SkyBot at Find My Trip: naka-login na user
const aiUserLimiter = makeLimiter(
  LIMITS.aiUser,
  'You are sending too many AI requests. Please wait a few minutes.',
  keyByUserId
);

// SkyBot at Find My Trip: guest (kung AI_REQUIRE_LOGIN=false)
const aiGuestLimiter = makeLimiter(
  LIMITS.aiGuest,
  'Guests can send only a few AI requests. Please log in to continue.'
);

// Pipili ng tamang limiter depende kung may user o guest
export function aiLimiter(req, res, next) {
  if (req.user) {
    return aiUserLimiter(req, res, next);
  }

  return aiGuestLimiter(req, res, next);
}

// AI Polish at Fill from Image (staff)
export const staffAiLimiter = makeLimiter(
  LIMITS.staffAi,
  'Too many AI requests. Please wait a few minutes.',
  keyByUserId
);

// Manage Staff (admin)
export const staffAdminLimiter = makeLimiter(
  LIMITS.staffAdmin,
  'Too many staff-management requests. Please wait a few minutes.',
  keyByUserId
);

// Pagpalit ng password
export const passwordLimiter = makeLimiter(
  LIMITS.password,
  'Too many password attempts. Please wait a few minutes.',
  keyByUserId
);
