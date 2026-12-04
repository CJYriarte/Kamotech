/*
  loginLock.js
  The rules for the login lockout (UC-1.1, exception: wrong password).

  What is saved (in the profiles table, only the server can change it):
    failed_login_attempts  how many wrong passwords in a row
    locked_until           the account is locked until this time

  The rule:
    1. A wrong password adds 1 to failed_login_attempts.
    2. At LOGIN_MAX_ATTEMPTS the account is locked for LOGIN_LOCK_MINUTES.
    3. A correct password sets the counter back to 0.

  The counting is done by a database function (SQL file 23), so it stays
  correct even when many wrong passwords arrive at the same time.

  These functions use the secret service-role connection (supabaseAdmin),
  so they must stay on the server.
*/

import { supabaseAdmin } from '../config/supabase.js';
import { LOGIN_MAX_ATTEMPTS, LOGIN_LOCK_MINUTES } from '../config/settings.js';



/*
  Find the id of the user that has this email.
  Returns the id as text.
  Returns '' when there is no such user.
  Returns null when the lookup itself failed (for example, the SQL
  function is not installed yet). Then the lockout is off for this login.
*/
export async function findUserIdByEmail(email) {
  const result = await supabaseAdmin.rpc('skys_find_user_id_by_email', { p_email: email });

  if (result.error) {
    console.error('[login] user lookup failed, lockout is OFF for this login:', result.error.message);
    return null;
  }

  if (typeof result.data === 'string') {
    return result.data;
  }

  return '';
}



/* Read the lock information of a user. Returns the profile or null. */
export async function loadLockInfo(userId) {
  const result = await supabaseAdmin
    .from('profiles')
    .select('id, is_active, failed_login_attempts, locked_until')
    .eq('id', userId)
    .maybeSingle();

  if (result.error) {
    console.error('[login] could not read the lock information:', result.error.message);
    return null;
  }

  return result.data;
}



/* How many minutes are left in the lock? 0 means the account is not locked. */
export function minutesLeft(profile) {
  if (!profile) {
    return 0;
  }

  if (!profile.locked_until) {
    return 0;
  }

  const lockedUntilTime = new Date(profile.locked_until).getTime();
  const millisecondsLeft = lockedUntilTime - Date.now();

  if (isNaN(millisecondsLeft)) {
    return 0;
  }

  if (millisecondsLeft <= 0) {
    return 0;
  }

  return Math.ceil(millisecondsLeft / 60000);
}



/*
  Count one wrong password.
  Returns true if this wrong password locked the account just now.
  Returns false in every other case (counted but not locked, or an error).
*/
export async function recordFailedAttempt(userId) {
  const result = await supabaseAdmin.rpc('skys_record_failed_login', {
    p_user_id: userId,
    p_max_attempts: LOGIN_MAX_ATTEMPTS,
    p_lock_minutes: LOGIN_LOCK_MINUTES,
  });

  if (result.error) {
    console.error('[login] could not save the failed attempt:', result.error.message);
    return false;
  }

  if (result.data === true) {
    return true;
  }

  return false;
}



/* A correct password: set the counter back to 0 and remove the old lock */
export async function clearFailedAttempts(profile) {
  let needsReset = false;

  if (profile.failed_login_attempts > 0) {
    needsReset = true;
  }

  if (profile.locked_until) {
    needsReset = true;
  }

  if (needsReset === false) {
    return;
  }

  const result = await supabaseAdmin
    .from('profiles')
    .update({ failed_login_attempts: 0, locked_until: null })
    .eq('id', profile.id);

  if (result.error) {
    console.error('[login] could not reset the counter:', result.error.message);
  }
}
