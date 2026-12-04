// =====================================================================
// supabase.js
// Gumagawa ng "admin" connection papuntang Supabase gamit ang
// SERVICE ROLE KEY. Mas malakas ito kessa sa normal na user (nilalagpasan
// nito ang RLS), kaya:
//   - sa SERVER lang ito gagamitin
//   - never ito ilalagay sa frontend 
// =====================================================================

import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

// Kapag kulang ang .env, stop agad.
if (!supabaseUrl || !supabaseServiceKey) {
  throw new Error('Missing Supabase environment variables in server/.env');
}

export const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});
