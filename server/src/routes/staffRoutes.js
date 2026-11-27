// =====================================================================
// staffRoutes.js
// Pag-manage ng STAFF accounts (csr at admin). ADMIN LANG ang pwede.
// Ang bawat route ay dumadaan sa:
//   verifyJwt -> requireRole(['admin']) -> limiter
// kaya hindi makakapasok ang walang login, customer, o CSR.
//
//   GET   /api/v1/staff                  listahan ng staff
//   POST  /api/v1/staff                  gumawa ng bagong staff
//   PATCH /api/v1/staff/:id/role         palitan ang role
//   PATCH /api/v1/staff/:id/active       i-activate / i-deactivate
//   POST  /api/v1/staff/:id/reset-password   bagong temporary password
// =====================================================================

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

// Lahat ng route sa file na ito: admin lang
router.use(verifyJwt, requireRole(ADMIN_ONLY), staffAdminLimiter);


// ---------------------------------------------------------------------
// Tulong na function: kunin ang staff na may ganitong id.
// Bumabalik ng { staff } kung okay, o { problem } kung may mali.
// "Staff" lang ang tinatanggap; bawal galawin ang customer dito.
// ---------------------------------------------------------------------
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


// ---------------------------------------------------------------------
// Ilan ang ACTIVE na admin ngayon? Para hindi mawalan ng admin ang system.
// Bumabalik ng number, o -1 kung nagka-error.
// ---------------------------------------------------------------------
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


// ---------------------------------------------------------------------
// GET /  -> listahan ng lahat ng staff
// ---------------------------------------------------------------------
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


// ---------------------------------------------------------------------
// POST /  -> gumawa ng bagong staff account
// Body: { email, full_name, role, contact_number?, password? }
//  - Kung walang "password", ang SERVER ang gagawa ng random temporary
//    password at ipapakita sa admin ISANG BESES lang.
//  - Palaging naka-"must_change_password" ang bagong staff, kaya
//    SILA LANG ang makakaalam ng huling password nila.
// ---------------------------------------------------------------------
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

  // ---- Password: galing sa admin (kung binigay) o gawa ng server ----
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
    // ---- Hakbang 1: gumawa ng login account sa Supabase Auth ----
    // Ang "user_metadata" ay binabasa ng signup trigger para mabuo ang profile.
    // Ilalagay lang natin ang contact_number kung may binigay.
    const metadata = { full_name: body.full_name.trim() };

    if (body.contact_number) {
      metadata.contact_number = String(body.contact_number).trim();
    }

    const { data: created, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email: body.email.trim(),
      password: temporaryPassword,
      email_confirm: true, // admin ang gumawa, kaya hindi na kailangan ng verification email
      user_metadata: metadata,
    });

    if (createError) {
      console.error('[staff] createUser failed:', createError.message);
      return res.status(400).json({ error: 'Could not create the account. The email may already be in use.' });
    }

    const newUserId = created.user.id;

    // ---- Hakbang 2: itakda ang tunay na role at ang "palitan ang password" ----
    // (customer ang default ng signup trigger; ang service role lang ang
    // pwedeng magpalit nito, kaya dito natin ginagawa)
    const { error: updateError } = await supabaseAdmin
      .from('profiles')
      .update({ role: body.role, must_change_password: true, is_active: true })
      .eq('id', newUserId);

    if (updateError) {
      console.error('[staff] role assignment failed:', updateError.message);

      // Burahin ang kalahating-nagawang account para walang "customer"
      // na aksidenteng naiwan na dapat sana ay staff.
      const { error: cleanupError } = await supabaseAdmin.auth.admin.deleteUser(newUserId);

      if (cleanupError) {
        // Hindi nabura: itala para maayos ng developer, at sabihan ang admin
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


// ---------------------------------------------------------------------
// PATCH /:id/role  -> palitan ang role ng staff (csr <-> admin)
// Body: { role }
// ---------------------------------------------------------------------
router.patch('/:id/role', async function (req, res) {
  const newRole = req.body ? req.body.role : undefined;

  if (!STAFF_ROLES.includes(newRole)) {
    return res.status(400).json({ error: 'Invalid role. Allowed: ' + STAFF_ROLES.join(', ') });
  }

  // Bawal palitan ang sarili mong role
  if (req.params.id === req.user.id) {
    return res.status(400).json({ error: 'You cannot change your own role' });
  }

  const found = await findStaffMember(req.params.id);

  if (found.problem) {
    return res.status(found.problem.status).json({ error: found.problem.message });
  }

  // Kapag ang ibababa ay admin, siguraduhing may matitira pang ibang admin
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


// ---------------------------------------------------------------------
// PATCH /:id/active  -> i-deactivate o i-activate ang staff
// Body: { is_active: true | false }
// Kapag dina-deactivate, hinaharang din natin ang login sa Supabase
// ("ban") para hindi na siya makapag-login muli.
// ---------------------------------------------------------------------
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

  // Huwag hayaang mawalan ng active admin
  if (!wantActive && found.staff.role === 'admin' && found.staff.is_active) {
    const activeAdmins = await countActiveAdmins();

    if (activeAdmins < 2) {
      return res.status(400).json({ error: 'There must always be at least one active admin' });
    }
  }

  const { error } = await supabaseAdmin
    .from('profiles')
    .update({ is_active: wantActive })
    .eq('id', req.params.id);

  if (error) {
    console.error('[staff] active update failed:', error.message);
    return res.status(500).json({ error: 'Something went wrong on the server' });
  }

  // Harangin / ibalik ang kakayahang mag-login sa Supabase Auth
  const banValue = wantActive ? 'none' : '876000h';

  const { error: banError } = await supabaseAdmin.auth.admin.updateUserById(req.params.id, {
    ban_duration: banValue,
  });

  if (banError) {
    // Naka-deactivate na sa profile (kaya hinaharang na ng server), pero
    // sabihin pa rin natin sa admin na may kulang.
    console.error('[staff] ban update failed:', banError.message);
    return res.status(500).json({ error: 'Profile updated, but the login block failed. Please try again.' });
  }

  res.status(200).json({ message: wantActive ? 'Account activated' : 'Account deactivated' });
});


// ---------------------------------------------------------------------
// POST /:id/reset-password  -> bagong temporary password (kung nakalimutan)
// Ipapakita ang bagong password ISANG BESES, at kailangan niyang palitan
// ito sa susunod na login.
// ---------------------------------------------------------------------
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
    .update({ must_change_password: true })
    .eq('id', req.params.id);

  if (flagError) {
    console.error('[staff] could not set must_change_password:', flagError.message);
    return res.status(500).json({ error: 'Something went wrong on the server' });
  }

  res.status(200).json({ message: 'Temporary password created', temporary_password: temporaryPassword });
});

export default router;
