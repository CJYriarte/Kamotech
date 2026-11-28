/*
  passwordRules.js
  One place for the password rule on the website.
  The same rule is used by the server (server/src/utils/validators.js)
  and should be set in Supabase (Authentication > Email provider).

  The rule:
    - at least 8 characters
    - at most 72 characters (the hashing method reads only 72)
    - at least one lowercase letter
    - at least one uppercase letter
    - at least one number
*/

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 72;

// A short text to show under a password box
export const PASSWORD_HINT = 
'Use at least ' + PASSWORD_MIN_LENGTH + ' character with a lowercase letter, an uppercase letter and a number. ';


/*
  Check a password.
  Returns a message about the problem, or '' (empty) when the password is okay.
*/
export function checkPasswordRule(password) {
  if (typeof password !== 'string' || password === '') {
    return 'Password is required.';
  }

  if (password.length < PASSWORD_MIN_LENGTH) {
    return 'Password must be at least ' + PASSWORD_MIN_LENGTH + ' characters.';
  }

  if (password.length > PASSWORD_MAX_LENGTH) {
    return 'Password must be at most ' + PASSWORD_MAX_LENGTH + ' characters.';
  }

  if (!/[a-z]/.test(password)) {
    return 'Password needs at least one lowercase letter.';
  }

  if (!/[A-Z]/.test(password)) {
    return 'Password needs at least one uppercase letter.';
  }

  if (!/[0-9]/.test(password)) {
    return 'Password needs at least one number.';
  }

  return '';
}
