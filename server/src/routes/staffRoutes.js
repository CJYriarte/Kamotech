/*
  staffRoutes.js
  Managing STAFF accounts (csr and admin). ONLY THE ADMIN can do this.
  Every route goes through:
    verifyJwt -> requireRole(['admin']) -> limiter
  so nobody without a login, no customer and no CSR can get in.

    GET   /api/v1/staff                      list of staff
    POST  /api/v1/staff                      create a new staff
    PATCH /api/v1/staff/:id/role             change the role
    PATCH /api/v1/staff/:id/active           activate / deactivate
    POST  /api/v1/staff/:id/reset-password   new temporary password
*/

import express from 'express';
import { supabaseAdmin } from '../config/supabase.js';
import { verifyJwt, requireRole } from '../middleware/authMiddleware.js';
import { staffAdminLimiter } from '../middleware/rateLimiter.js';
import { STAFF_ROLES, ADMIN_ONLY, MAX_SHORT_TEXT_LENGTH } from '../config/settings.js';
import {
  isValidEmail,
  isTextWithin,
  isOptionalTextWithin,
  isUuid,
  checkPasswordStrength,
} from '../utils/validators.js';
import { generateTempPassword } from '../utils/passwords.js';

const router = express.Router();

// All routes in this file: admin only
router.use(verifyJwt, requireRole(ADMIN_ONLY), staffAdminLimiter);


/*
  Helper function: get the staff that has this id.
  Returns { staff } if it is okay, or { problem } if something is wrong.
  Only "staff" is accepted; a customer must not be touched here.
*/
async function findStaffMember(id) {
  if (!isUuid(id)) {
    return { problem: { status: 400, message: 'Invalid staff id' } };
  }

  const { data, error } = await supabaseAdmin
    .from('profiles')
    .select('id, role, is_active')
    .eq('id', id)
    .maybeSingle();

  if (error) {
    console.error('[staff] lookup failed:', error.message);
    return { problem: { status: 500, message: 'Something went wrong on the server' } };
  }

  if (!data || !STAFF_ROLES.includes(data.role)) {
    return { problem: { status: 404, message: 'Staff account not found' } };
  }

  return { staff: data };
}


/*
  How many ACTIVE admins are there now? So the system never has no admin.
  Returns a number, or -1 if there was an error.
*/
async function countActiveAdmins() {
  const { count, error } = await supabaseAdmin
    .from('profiles')
    .select('id', { count: 'exact', head: true })
    .eq('role', 'admin')
    .eq('is_active', true);

  if (error) {
    console.error('[staff] admin count failed:', error.message);
    return -1;
  }

  return count;
}


// GET /  -> list of all staff
router.get('/', async function (req, res) {
  const { data, error } = await supabaseAdmin
    .from('profiles')
    .select('id, full_name, contact_number, role, is_active, must_change_password, created_at')
    .in('role', STAFF_ROLES)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('[staff] list failed:', error.message);
    return res.status(500).json({ error: 'Something went wrong on the server' });
  }

  res.status(200).json({ staff: data });
});


/*
  POST /  -> create a new staff account
  Body: { email, full_name, role, contact_number?, password? }
   - If there is no "password", the SERVER makes a random temporary
     password and shows it to the admin only ONE TIME.
   - A new staff always has "must_change_password", so ONLY THEY
     will know their final password.
*/
router.post('/', async function (req, res) {
  const body = req.body || {};

  // ---- Validation ----
  if (!isValidEmail(body.email)) {
    return res.status(400).json({ error: 'A valid email is required' });
  }

  if (!isTextWithin(body.full_name, MAX_SHORT_TEXT_LENGTH)) {
    return res.status(400).json({ error: 'full_name is required' });
  }

  if (!isOptionalTextWithin(body.contact_number, 30)) {
    return res.status(400).json({ error: 'contact_number is too long' });
  }

  if (!STAFF_ROLES.includes(body.role)) {
    return res.status(400).json({ error: 'Invalid role. Allowed: ' + STAFF_ROLES.join(', ') });
  }

  // ---- Password: from the admin (if given) or made by the server ----
  let temporaryPassword = '';
  let generated = false;

  if (body.password === undefined || body.password === null || body.password === '') {
    temporaryPassword = generateTempPassword();
    generated = true;
  } else {
    const passwordProblem = checkPasswordStrength(body.password);

    if (passwordProblem !== '') {
      return res.status(400).json({ error: passwordProblem });
    }

    temporaryPassword = body.password;
  }

  try {
    /*
      ---- Step 1: create the login account in Supabase Auth ----
      "user_metadata" is read by the signup trigger to build the profile.
      We add contact_number only if one was given.
    */
    const metadata = { full_name: body.full_name.trim() };

    if (body.contact_number) {
      metadata.contact_number = String(body.contact_number).trim();
    }

    const { data: created, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email: body.email.trim(),
      password: temporaryPassword,
      email_confirm: true, // the admin made it, so no verification email is needed
      user_metadata: metadata,
    });

    if (createError) {
      console.error('[staff] createUser failed:', createError.message);
      return res.status(400).json({ error: 'Could not create the account. The email may already be in use.' });
    }

    const newUserId = created.user.id;

    /*
      ---- Step 2: set the real role and "must change password" ----
      (the signup trigger makes everyone a customer; only the service role
      can change that, so we do it here)
    */
    const { error: updateError } = await supabaseAdmin
      .from('profiles')
      .update({ role: body.role, must_change_password: true, is_active: true })
      .eq('id', newUserId);

    if (updateError) {
      console.error('[staff] role assignment failed:', updateError.message);

      /*
        Delete the half-created account, so no "customer" is left by
        accident when it should be a staff.
      */
      const { error: cleanupError } = await supabaseAdmin.auth.admin.deleteUser(newUserId);

      if (cleanupError) {
        // Could not delete it: write it in the log so the developer can fix it, and tell the admin
        console.error('[staff] cleanup failed for ' + newUserId + ':', cleanupError.message);
        return res.status(500).json({ error: 'Could not finish creating the account, and the half-created account could not be removed. Please check the user list.' });
      }

      return res.status(500).json({ error: 'Could not finish creating the account. Nothing was saved.' });
    }

    const response = { message: 'Staff account created', user_id: newUserId };

    if (generated) {
      response.temporary_password = temporaryPassword;
    }

    return res.status(201).json(response);
  } catch (err) {
    console.error('[staff] create error:', err.message);
    return res.status(500).json({ error: 'Something went wrong on the server' });
  }
});


/*
  PATCH /:id/role  -> change the role of a staff (csr <-> admin)
  Body: { role }
*/
router.patch('/:id/role', async function (req, res) {
  const newRole = req.body ? req.body.role : undefined;

  if (!STAFF_ROLES.includes(newRole)) {
    return res.status(400).json({ error: 'Invalid role. Allowed: ' + STAFF_ROLES.join(', ') });
  }

  // Not allowed to change your own role
  if (req.params.id === req.user.id) {
    return res.status(400).json({ error: 'You cannot change your own role' });
  }

  const found = await findStaffMember(req.params.id);

  if (found.problem) {
    return res.status(found.problem.status).json({ error: found.problem.message });
  }

  // If we are lowering an admin, make sure another admin is still left
  if (found.staff.role === 'admin' && newRole !== 'admin' && found.staff.is_active) {
    const activeAdmins = await countActiveAdmins();

    if (activeAdmins < 2) {
      return res.status(400).json({ error: 'There must always be at least one active admin' });
    }
  }

  const { error } = await supabaseAdmin
    .from('profiles')
    .update({ role: newRole })
    .eq('id', req.params.id);

  if (error) {
    console.error('[staff] role update failed:', error.message);
    return res.status(500).json({ error: 'Something went wrong on the server' });
  }

  res.status(200).json({ message: 'Role updated' });
});


/*
  PATCH /:id/active  -> deactivate or activate a staff
  Body: { is_active: true | false }
  When we deactivate, we also block the login in Supabase ("ban")
  so the person cannot log in again.
*/
router.patch('/:id/active', async function (req, res) {
  const wantActive = req.body ? req.body.is_active : undefined;

  if (typeof wantActive !== 'boolean') {
    return res.status(400).json({ error: 'is_active must be true or false' });
  }

  if (req.params.id === req.user.id) {
    return res.status(400).json({ error: 'You cannot deactivate your own account' });
  }

  const found = await findStaffMember(req.params.id);

  if (found.problem) {
    return res.status(found.problem.status).json({ error: found.problem.message });
  }

  // Do not let the system lose its last active admin
  if (!wantActive && found.staff.role === 'admin' && found.staff.is_active) {
    const activeAdmins = await countActiveAdmins();

    if (activeAdmins < 2) {
      return res.status(400).json({ error: 'There must always be at least one active admin' });
    }
  }

  /*
    Activating an account also removes any login lock, so the admin can
    unlock a staff member who typed the password wrong too many times.
  */
  let activeChanges = { is_active: wantActive };

  if (wantActive) {
    activeChanges = { is_active: true, failed_login_attempts: 0, locked_until: null };
  }

  const { error } = await supabaseAdmin
    .from('profiles')
    .update(activeChanges)
    .eq('id', req.params.id);

  if (error) {
    console.error('[staff] active update failed:', error.message);
    return res.status(500).json({ error: 'Something went wrong on the server' });
  }

  // Block / allow again the login in Supabase Auth
  const banValue = wantActive ? 'none' : '876000h';

  const { error: banError } = await supabaseAdmin.auth.admin.updateUserById(req.params.id, {
    ban_duration: banValue,
  });

  if (banError) {
    /*
      The profile is already deactivated (so the server already blocks the person),
      but we still tell the admin that something is missing.
    */
    console.error('[staff] ban update failed:', banError.message);
    return res.status(500).json({ error: 'Profile updated, but the login block failed. Please try again.' });
  }

  res.status(200).json({ message: wantActive ? 'Account activated' : 'Account deactivated' });
});


/*
  POST /:id/reset-password  -> new temporary password (if it was forgotten)
  The new password is shown ONE TIME, and the person must change it
  at the next login.
*/
router.post('/:id/reset-password', async function (req, res) {
  if (req.params.id === req.user.id) {
    return res.status(400).json({ error: 'Use the normal password change for your own account' });
  }

  const found = await findStaffMember(req.params.id);

  if (found.problem) {
    return res.status(found.problem.status).json({ error: found.problem.message });
  }

  const temporaryPassword = generateTempPassword();

  const { error: passwordError } = await supabaseAdmin.auth.admin.updateUserById(req.params.id, {
    password: temporaryPassword,
  });

  if (passwordError) {
    console.error('[staff] reset password failed:', passwordError.message);
    return res.status(500).json({ error: 'Something went wrong on the server' });
  }

  const { error: flagError } = await supabaseAdmin
    .from('profiles')
    .update({ must_change_password: true, failed_login_attempts: 0, locked_until: null })
    .eq('id', req.params.id);

  if (flagError) {
    console.error('[staff] could not set must_change_password:', flagError.message);
    return res.status(500).json({ error: 'Something went wrong on the server' });
  }

  res.status(200).json({ message: 'Temporary password created', temporary_password: temporaryPassword });
});

export default router;
