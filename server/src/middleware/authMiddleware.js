// =====================================================================
// authMiddleware.js
// Ang "middleware" ay parang GUWARDIYA sa pinto ng bawat route.
// Bago makapasok ang request, dumadaan muna dito.
//
// Ang trabaho ng guwardiya:
//   1) Kunin ang login token mula sa header ("Authorization: Bearer ...")
//   2) Itanong sa Supabase kung totoo ang token (hindi pwedeng peke)
//   3) Hanapin ang profile ng user sa DATABASE para malaman ang ROLE niya
//      (HINDI tayo naniniwala sa role na galing sa browser)
//   4) Harangin kung deactivated, naka-lock, o kailangan pang palitan
//      ang password
// =====================================================================

import { supabaseAdmin } from '../config/supabase.js';


// ---------------------------------------------------------------------
// Kunin ang token sa header. Kung wala o mali ang format, bumabalik ng ''.
// Ang tamang header ay ganito:  Authorization: Bearer abc123...
// ---------------------------------------------------------------------
function getTokenFromRequest(req) {
  const authHeader = req.headers.authorization;

  if (typeof authHeader !== 'string') {
    return '';
  }

  if (!authHeader.startsWith('Bearer ')) {
    return '';
  }

  return authHeader.slice(7).trim();
}


// ---------------------------------------------------------------------
// Alamin kung SINO ang may-ari ng token at ano ang profile niya.
// Ang bumabalik ay isa sa dalawa:
//   { user, profile }   -> okay
//   { problem }         -> may problema (may status at mensahe)
// ---------------------------------------------------------------------
async function loadUserFromToken(token) {
  // Hakbang 1: itanong sa Supabase kung totoo ang token
  const { data, error } = await supabaseAdmin.auth.getUser(token);

  if (error || !data || !data.user) {
    return { problem: { status: 401, message: 'Unauthorized: Invalid token' } };
  }

  const user = data.user;

  // Hakbang 2: kunin ang profile (dito nakatago ang role)
  const { data: profile, error: profileError } = await supabaseAdmin
    .from('profiles')
    .select('role, full_name, is_active, must_change_password, locked_until')
    .eq('id', user.id)
    .maybeSingle();

  if (profileError) {
    // Itatala natin ang totoong dahilan sa server, pero hindi ito ipapakita sa user
    console.error('[auth] Could not load profile:', profileError.message);
    return { problem: { status: 500, message: 'Internal Server Error' } };
  }

  if (!profile) {
    return { problem: { status: 403, message: 'Forbidden: User profile not found' } };
  }

  // Hakbang 3: deactivated ba ang account?
  if (profile.is_active === false) {
    return { problem: { status: 403, message: 'Forbidden: This account is deactivated' } };
  }

  // Hakbang 4: naka-lock ba ang account (dahil sa maraming maling login)?
  if (profile.locked_until) {
    const lockedUntilTime = new Date(profile.locked_until).getTime();

    if (lockedUntilTime > Date.now()) {
      return { problem: { status: 403, message: 'Forbidden: This account is temporarily locked' } };
    }
  }

  return { user: user, profile: profile };
}


// ---------------------------------------------------------------------
// Ilagay sa req.user ang mga datos na kailangan ng mga route.
// ---------------------------------------------------------------------
function attachUserToRequest(req, user, profile) {
  req.user = {
    id: user.id,
    email: user.email,
    role: profile.role,
    full_name: profile.full_name,
    must_change_password: profile.must_change_password === true,
  };
}


// ---------------------------------------------------------------------
// Gumagawa ng guwardiya. Ang "allowPasswordChange" ay para sa 2 route
// lang (/me at /change-password) na pwedeng gamitin kahit hindi pa
// napapalitan ang temporary password.
// ---------------------------------------------------------------------
function makeVerifier(allowPasswordChange) {
  return async function verifier(req, res, next) {
    const token = getTokenFromRequest(req);

    if (token === '') {
      return res.status(401).json({ error: 'Unauthorized: Missing or invalid token format' });
    }

    try {
      const result = await loadUserFromToken(token);

      if (result.problem) {
        return res.status(result.problem.status).json({ error: result.problem.message });
      }

      attachUserToRequest(req, result.user, result.profile);

      // Kung temporary pa ang password, bawal pang gumamit ng ibang route.
      if (req.user.must_change_password && !allowPasswordChange) {
        return res.status(403).json({
          error: 'You must change your temporary password first',
          code: 'PASSWORD_CHANGE_REQUIRED',
        });
      }

      next();
    } catch (err) {
      console.error('[auth] Unexpected error:', err.message);
      return res.status(500).json({ error: 'Internal Server Error' });
    }
  };
}


// Karaniwang guwardiya: kailangan naka-login AT napalitan na ang temp password
export const verifyJwt = makeVerifier(false);

// Para sa /me at /change-password lang
export const verifyJwtAllowPasswordChange = makeVerifier(true);


// ---------------------------------------------------------------------
// Optional login: kung may token, alamin kung sino. Kung wala (o mali),
// ituring na GUEST. Ginagamit lang kapag AI_REQUIRE_LOGIN=false.
// ---------------------------------------------------------------------
export async function optionalJwt(req, res, next) {
  const token = getTokenFromRequest(req);

  if (token === '') {
    req.user = null;
    return next();
  }

  try {
    const result = await loadUserFromToken(token);

    if (result.problem || result.profile.must_change_password) {
      req.user = null;
    } else {
      attachUserToRequest(req, result.user, result.profile);
    }
  } catch (err) {
    req.user = null;
  }

  next();
}


// ---------------------------------------------------------------------
// Role guard: ang role lang na nasa listahan ang pwede.
// Gamitin ito PAGKATAPOS ng verifyJwt.
// Halimbawa: requireRole(['admin'])
// ---------------------------------------------------------------------
export function requireRole(allowedRoles) {
  return function roleGuard(req, res, next) {
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden: You do not have permission for this action' });
    }

    next();
  };
}
