/*
  rateLimiter.js
  Limits how many times one person can call the server inside some minutes.
  It protects us from:
    - using up the AI quota (every Gemini call has a limit and a cost)
    - guessing passwords or spamming the server
  When the limit is passed: HTTP 429 "Too many requests".
  The numbers are in config/settings.js (LIMITS).
*/

import rateLimit from 'express-rate-limit';
import { LIMITS } from '../config/settings.js';


/*
  This function makes a limiter from one rule.
  keyFunction = how we know who the person is (user id or IP).
  If there is no keyFunction, the IP address is used.
*/
function makeLimiter(rule, message, keyFunction, extraOptions) {
  const options = {
    windowMs: rule.windowMinutes * 60 * 1000,
    limit: rule.max,
    standardHeaders: true,   // send the RateLimit-* headers
    legacyHeaders: false,
    message: { error: message },
  };

  if (keyFunction) {
    options.keyGenerator = keyFunction;
  }

  /* Extra options, for example skipSuccessfulRequests */
  if (extraOptions) {
    Object.assign(options, extraOptions);
  }

  return rateLimit(options);
}


// Get the user id (so the count is for each person, not for each IP)
function keyByUserId(req) {
  return 'user:' + req.user.id;
}


// ---------- The limiters ----------

// All requests, for each IP
export const globalLimiter = makeLimiter(
  LIMITS.global,
  'Too many requests. Please slow down and try again later.'
);

// SkyBot and Find My Trip: logged-in user
const aiUserLimiter = makeLimiter(
  LIMITS.aiUser,
  'You are sending too many AI requests. Please wait a few minutes.',
  keyByUserId
);

// SkyBot and Find My Trip: guest (when AI_REQUIRE_LOGIN=false)
const aiGuestLimiter = makeLimiter(
  LIMITS.aiGuest,
  'Guests can send only a few AI requests. Please log in to continue.'
);

// Choose the right limiter, depending on a user or a guest
export function aiLimiter(req, res, next) {
  if (req.user) {
    return aiUserLimiter(req, res, next);
  }

  return aiGuestLimiter(req, res, next);
}

// AI Polish and Fill from Image (staff)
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

// Changing the password
export const passwordLimiter = makeLimiter(
  LIMITS.password,
  'Too many password attempts. Please wait a few minutes.',
  keyByUserId
);


/*
  Login: counts only the requests that FAILED (wrong password, locked,
  bad input). A correct login is not counted, so normal users are not
  blocked. This limit is for each IP address. The lock for each account
  is a separate rule (see services/loginLock.js).
*/
export const loginLimiter = makeLimiter(
  LIMITS.login,
  'Too many failed login attempts from this device. Please wait a few minutes.',
  undefined,
  { skipSuccessfulRequests: true }
);
