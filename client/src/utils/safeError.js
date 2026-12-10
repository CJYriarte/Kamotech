/*
  safeError.js

  Gives the user a safe message when something fails.
  We never show database details (table names, column names, rule names).

  Our own database functions raise their errors with the code P0001.
  Those messages are written for people, so they are safe to show.
  All other errors get a short, friendly message.
*/

export function safeMessage(error, fallback) {
  const backup = fallback || 'Something went wrong. Please try again.';

  if (!error) return backup;

  const code = error.code || '';
  const text = typeof error.message === 'string' ? error.message : '';

  /* A message we wrote ourselves inside a database function */
  if (code === 'P0001' && text) return text;

  /* Known database problems, in plain words */
  if (code === '23505') return 'That value already exists. Please check for duplicates.';
  if (code === '23514') return 'One of the values is not allowed. Please check the form.';
  if (code === '23503') return 'This record is still used by another record.';
  if (code === '23502') return 'A required field is empty.';
  if (code === '42501') return 'Your role is not allowed to do this.';

  return backup;
}
