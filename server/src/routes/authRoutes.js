/*
  authRoutes.js
  Routes about the account of the user who is logging in or is logged in.

    POST /api/v1/auth/login            log in (with the lockout rule)
    GET  /api/v1/auth/me               who am I and what is my role
    POST /api/v1/auth/change-password  change the temporary password
*/

import express from 'express';
import { supabaseAdmin } from '../config/supabase.js';
import { makeAnonClient } from '../config/supabaseAnon.js';
import { MAX_LOGIN_PASSWORD_LENGTH, LOGIN_LOCK_MINUTES } from '../config/settings.js';
import { verifyJwtAllowPasswordChange } from '../middleware/authMiddleware.js';
import { passwordLimiter, loginLimiter } from '../middleware/rateLimiter.js';
import { checkPasswordStrength, isValidEmail } from '../utils/validators.js';
import {
  findUserIdByEmail,
  loadLockInfo,
  minutesLeft,
  recordFailedAttempt,
  clearFailedAttempts,
} from '../services/loginLock.js';

const router = express.Router();



/* The message when an account is locked */
function lockedMessage(minutes) {
  let word = 'minutes';

  if (minutes === 1) {
    word = 'minute';
  }

  return 'Too many failed attempts. Please try again in ' + minutes + ' ' + word + '.';
}



/* Get the text of a Supabase error. Returns '' if there is no text. */
function getErrorText(error) {
  if (typeof error.message === 'string') {
    return error.message;
  }

  return '';
}



/* Did Supabase say that the email or the password is wrong? */
function isWrongPassword(error) {
  if (error.code === 'invalid_credentials') {
    return true;
  }

  return /invalid login credentials/i.test(getErrorText(error));
}



/* Did Supabase say that the account is banned (deactivated)? */
function isBanned(error) {
  if (error.code === 'user_banned') {
    return true;
  }

  return /banned/i.test(getErrorText(error));
}



/* Did Supabase say that the email is not confirmed yet? */
function isEmailNotConfirmed(error) {
  if (error.code === 'email_not_confirmed') {
    return true;
  }

  return /email not confirmed/i.test(getErrorText(error));
}



/*
  POST /login
  Body: { "email": "...", "password": "..." }

  The steps:
    1. Check the input.
    2. If the account is locked, say so. We do not even try the password.
    3. Ask Supabase to check the password.
    4. Wrong password: count it. At the limit, the account is locked.
    5. Correct password: set the counter back to 0 and send the session.

  A wrong email and a wrong password get the SAME message
  ("Invalid email or password"), so nobody can find out which emails
  have an account. We never write the password in the logs.
*/
router.post('/login', loginLimiter, async function (req, res) {
  /* Never let a browser or a proxy keep a response that has tokens */
  res.set('Cache-Control', 'no-store');

  /* Step 1: check the input */
  let body = req.body;

  if (!body) {
    body = {};
  }

  let email = '';

  if (typeof body.email === 'string') {
    email = body.email.trim().toLowerCase();
  }

  const password = body.password;
  let passwordOk = false;

  if (typeof password === 'string') {
    if (password.length > 0 && password.length <= MAX_LOGIN_PASSWORD_LENGTH) {
      passwordOk = true;
    }
  }

  if (!isValidEmail(email) || !passwordOk) {
    return res.status(400).json({ error: 'Please enter your email and password.' });
  }

  const anonClient = makeAnonClient();

  if (!anonClient) {
    console.error('[login] SUPABASE_URL or SUPABASE_ANON_KEY is missing in server/.env');
    return res.status(500).json({ error: 'Login is not set up on the server yet.' });
  }

  try {
    /* Step 2: is the account locked? */
    const userId = await findUserIdByEmail(email);
    let lockInfo = null;

    if (userId) {
      lockInfo = await loadLockInfo(userId);
    }

    const minutes = minutesLeft(lockInfo);

    if (minutes > 0) {
      return res.status(429).json({
        error: lockedMessage(minutes),
        code: 'ACCOUNT_LOCKED',
        retry_after_minutes: minutes,
      });
    }

    /* Step 3: ask Supabase to check the password */
    const result = await anonClient.auth.signInWithPassword({ email: email, password: password });

    if (result.error) {
      const error = result.error;

      /* Step 4: a wrong password counts as a failed attempt */
      if (isWrongPassword(error)) {
        if (lockInfo) {
          const justLocked = await recordFailedAttempt(lockInfo.id);

          if (justLocked) {
            return res.status(429).json({
              error: lockedMessage(LOGIN_LOCK_MINUTES),
              code: 'ACCOUNT_LOCKED',
              retry_after_minutes: LOGIN_LOCK_MINUTES,
            });
          }
        }

        return res.status(401).json({ error: 'Invalid email or password' });
      }

      /* The cases below are not wrong passwords, so they are NOT counted */
      if (isBanned(error)) {
        return res.status(403).json({
          error: 'This account is deactivated. Please contact the administrator.',
          code: 'ACCOUNT_DEACTIVATED',
        });
      }

      if (isEmailNotConfirmed(error)) {
        return res.status(403).json({
          error: 'Please confirm your email first. Check your inbox for the confirmation link.',
          code: 'EMAIL_NOT_CONFIRMED',
        });
      }

      if (error.status === 429) {
        return res.status(429).json({ error: 'Too many sign-in attempts. Please wait a few minutes and try again.' });
      }

      console.error('[login] Supabase sign in failed:', error.message);
      return res.status(503).json({ error: 'Could not sign in right now. Please try again.' });
    }

    const data = result.data;

    if (!data || !data.session || !data.user) {
      console.error('[login] Supabase gave no session');
      return res.status(503).json({ error: 'Could not sign in right now. Please try again.' });
    }

    /* Step 5: the password is correct */
    let profile = lockInfo;

    if (!profile) {
      profile = await loadLockInfo(data.user.id);
    }

    if (profile) {
      if (profile.is_active === false) {
        return res.status(403).json({
          error: 'This account is deactivated. Please contact the administrator.',
          code: 'ACCOUNT_DEACTIVATED',
        });
      }

      await clearFailedAttempts(profile);
    }

    return res.status(200).json({
      session: {
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
        expires_in: data.session.expires_in,
        expires_at: data.session.expires_at,
        token_type: data.session.token_type,
      },
    });
  } catch (err) {
    console.error('[login] unexpected error:', err.message);
    return res.status(500).json({ error: 'Something went wrong on the server' });
  }
});



/*
  GET /me
  The website uses this to find out if the user still has to change the
  temporary password (must_change_password).
*/
router.get('/me', verifyJwtAllowPasswordChange, function (req, res) {
  res.status(200).json({
    user: {
      id: req.user.id,
      email: req.user.email,
      full_name: req.user.full_name,
      role: req.user.role,
      must_change_password: req.user.must_change_password,
    },
  });
});


/*
  POST /change-password
  Body: { "new_password": "..." }
  The SERVER changes the password AND removes "must_change_password".
  It is one step, so the flag cannot be cleared without a real change.
*/
router.post(
  '/change-password',
  verifyJwtAllowPasswordChange,
  passwordLimiter,
  async function (req, res) {
    const newPassword = req.body ? req.body.new_password : undefined;

    /* 1) Is the new password strong enough? */
    const problem = checkPasswordStrength(newPassword);

    if (problem !== '') {
      return res.status(400).json({ error: problem });
    }

    try {
      /* 2) Change the password in Supabase Auth */
      const { error: passwordError } = await supabaseAdmin.auth.admin.updateUserById(
        req.user.id,
        { password: newPassword }
      );

      if (passwordError) {
        console.error('[auth] change-password failed:', passwordError.message);
        return res.status(400).json({ error: 'Could not change the password' });
      }

      /* 3) Remove "must_change_password" */
      const { error: flagError } = await supabaseAdmin
        .from('profiles')
        .update({ must_change_password: false })
        .eq('id', req.user.id);

      if (flagError) {
        console.error('[auth] could not clear must_change_password:', flagError.message);
        return res.status(500).json({ error: 'Password changed, but the account flag was not updated. Please contact the admin.' });
      }

      return res.status(200).json({ message: 'Password changed' });
    } catch (err) {
      console.error('[auth] change-password error:', err.message);
      return res.status(500).json({ error: 'Something went wrong on the server' });
    }
  }
);

export default router;
