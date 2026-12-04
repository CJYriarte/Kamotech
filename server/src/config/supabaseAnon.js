/*
  supabaseAnon.js
  Makes a Supabase client that uses the public ANON key.
  We use it only to check a login (email and password) for the user.

  Why a new client for each login?
  A client keeps the session in memory after a sign in. If many users
  shared one client, the sessions could get mixed up. A new client
  for each login keeps every login separate. Nothing is saved.

  The anon key is public by design. It is NOT the secret service-role key.
*/

import { createClient } from '@supabase/supabase-js';


export function makeAnonClient() {
  const url = process.env.SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY;

  /* If the key is missing we return null, and the route tells the user */
  if (!url || !anonKey) {
    return null;
  }

  return createClient(url, anonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
}
