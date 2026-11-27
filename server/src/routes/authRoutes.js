// =====================================================================
// authRoutes.js
// Mga route tungkol sa sariling account ng naka-login na user.
//   GET  /api/v1/auth/me               -> sino ako at ano ang role ko
//   POST /api/v1/auth/change-password  -> palitan ang temporary password
// =====================================================================

import express from 'express';
import { supabaseAdmin } from '../config/supabase.js';
import { verifyJwtAllowPasswordChange } from '../middleware/authMiddleware.js';
import { passwordLimiter } from '../middleware/rateLimiter.js';
import { checkPasswordStrength } from '../utils/validators.js';

const router = express.Router();


// ---------------------------------------------------------------------
// GET /me
// Ginagamit ng frontend para malaman kung kailangan pang palitan ang
// temporary password (must_change_password).
// ---------------------------------------------------------------------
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


// ---------------------------------------------------------------------
// POST /change-password
// Body: { "new_password": "..." }
// Ang SERVER ang nagpapalit ng password AT nagtatanggal ng
// "must_change_password". Ginawa nating iisang hakbang para hindi
// maiwasan ang pagpalit (hindi pwedeng i-clear ang flag nang hindi
// talaga napalitan ang password).
// ---------------------------------------------------------------------
router.post(
  '/change-password',
  verifyJwtAllowPasswordChange,
  passwordLimiter,
  async function (req, res) {
    const newPassword = req.body ? req.body.new_password : undefined;

    // 1) Tingnan kung matibay ang bagong password
    const problem = checkPasswordStrength(newPassword);

    if (problem !== '') {
      return res.status(400).json({ error: problem });
    }

    try {
      // 2) Palitan ang password sa Supabase Auth
      const { error: passwordError } = await supabaseAdmin.auth.admin.updateUserById(
        req.user.id,
        { password: newPassword }
      );

      if (passwordError) {
        console.error('[auth] change-password failed:', passwordError.message);
        return res.status(400).json({ error: 'Could not change the password' });
      }

      // 3) Tanggalin ang "must_change_password"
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
