/*
  customerRoutes.js
  UC-1.2: the ADMIN can deactivate a CUSTOMER account, and activate it again.
  ADMIN ONLY.

    GET   /api/v1/customers               list of customers
    PATCH /api/v1/customers/:id/active    activate or deactivate

  Every route goes through: verifyJwt -> requireRole(['admin']) -> limiter.
  So a person who is not logged in, a customer, or a CSR cannot use them.

  We never delete the account or the bookings of the customer.
  We only close the ability to log in (is_active in the profile, and a
  "ban" in Supabase Auth).
*/

import express from 'express';
import { supabaseAdmin } from '../config/supabase.js';
import { verifyJwt, requireRole } from '../middleware/authMiddleware.js';
import { staffAdminLimiter } from '../middleware/rateLimiter.js';
import { ADMIN_ONLY } from '../config/settings.js';
import { isUuid } from '../utils/validators.js';

const router = express.Router();

// All routes in this file are for the admin only
router.use(verifyJwt, requireRole(ADMIN_ONLY), staffAdminLimiter);


// The most customers returned in one call (so the response stays small)
const MAX_CUSTOMERS = 500;


/*
  GET /  -> list of customers
  We return only the details that are needed (no password, no ID numbers).
*/
router.get('/', async function (req, res) {
  const { data, error } = await supabaseAdmin
    .from('profiles')
    .select('id, full_name, contact_number, is_active, created_at')
    .eq('role', 'customer')
    .order('created_at', { ascending: false })
    .limit(MAX_CUSTOMERS);

  if (error) {
    console.error('[customers] list failed:', error.message);
    return res.status(500).json({ error: 'Something went wrong on the server' });
  }

  res.status(200).json({ customers: data });
});


/*
  PATCH /:id/active  -> deactivate or activate the customer
  Body: { is_active: true | false }
*/
router.patch('/:id/active', async function (req, res) {
  const wantActive = req.body ? req.body.is_active : undefined;

  if (typeof wantActive !== 'boolean') {
    return res.status(400).json({ error: 'is_active must be true or false' });
  }

  if (!isUuid(req.params.id)) {
    return res.status(400).json({ error: 'Invalid customer id' });
  }

  // Make sure the target is a CUSTOMER (staff accounts are handled in /staff)
  const { data: found, error: findError } = await supabaseAdmin
    .from('profiles')
    .select('id, role, is_active')
    .eq('id', req.params.id)
    .maybeSingle();

  if (findError) {
    console.error('[customers] lookup failed:', findError.message);
    return res.status(500).json({ error: 'Something went wrong on the server' });
  }

  if (!found || found.role !== 'customer') {
    return res.status(404).json({ error: 'Customer account not found' });
  }

  /*
    Step 1: save it in the profile.
    Activating an account also removes any login lock.
  */
  let activeChanges = { is_active: wantActive };

  if (wantActive) {
    activeChanges = { is_active: true, failed_login_attempts: 0, locked_until: null };
  }

  const { error: updateError } = await supabaseAdmin
    .from('profiles')
    .update(activeChanges)
    .eq('id', req.params.id);

  if (updateError) {
    console.error('[customers] active update failed:', updateError.message);
    return res.status(500).json({ error: 'Something went wrong on the server' });
  }

  // Step 2: block (or allow again) the login in Supabase Auth
  const banValue = wantActive ? 'none' : '876000h';

  const { error: banError } = await supabaseAdmin.auth.admin.updateUserById(req.params.id, {
    ban_duration: banValue,
  });

  if (banError) {
    console.error('[customers] ban update failed:', banError.message);
    return res.status(500).json({ error: 'Profile updated, but the login block failed. Please try again.' });
  }

  res.status(200).json({ message: wantActive ? 'Account activated' : 'Account deactivated' });
});

export default router;
