// =====================================================================
// pages/auth/ChangePasswordPage.jsx   (Route: /change-password)
// Para sa staff na bagong gawa o na-reset ang account: pinapalitan nila
// ang temporary password ng sarili nilang password.
// SILA LANG ang makakaalam ng bagong password (UC-1.3 / UC-1.4).
//
// Daloy:
//  1. Ilalagay ang bagong password + confirm.
//  2. Tatawag sa server: POST /auth/change-password
//  3. Kapag nagtagumpay, kinakansela ng Supabase ang lumang session,
//     kaya ila-log-out natin siya at ibabalik sa login na may mensahe.
// =====================================================================

import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../services/apiClient';
import Button from '../../components/common/Button';
import PasswordInput from '../../components/common/PasswordInput';
import logo from '../../assets/branding/logo.png';
import bgStaffPortal from '../../assets/branding/bg-staff-portal.png';



// Pareho ng patakaran ng server (para mabilis ang mensahe sa screen)
const MIN_LENGTH = 8;
const MAX_LENGTH = 72;



// Bumabalik ng mensahe ng problema, o '' kung okay ang password
function checkNewPassword(password, confirm) {
  if (password.length < MIN_LENGTH) {
    return 'Password must be at least ' + MIN_LENGTH + ' characters.';
  }

  if (password.length > MAX_LENGTH) {
    return 'Password must be at most ' + MAX_LENGTH + ' characters.';
  }

  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return 'Password must contain at least one letter and one number.';
  }

  if (password !== confirm) {
    return 'Passwords do not match.';
  }

  return '';
}



export default function ChangePasswordPage() {
  const { user, profile, signOut } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({ password: '', confirm: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Nagiging true kapag tapos na ang pagpalit (para hindi tayo mapa-redirect
  // ng ibang tseke habang nilolog-out natin ang user)
  const [finished, setFinished] = useState(false);

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });



  // Kapag natapos na, ipakita lang ang mensahe habang nagla-log-out
  if (finished) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-navy-main text-white text-sm">
        Password changed. Signing you out…
      </div>
    );
  }

  // Walang login -> sa login page
  if (!user) {
    return <Navigate to="/admin/login" replace />;
  }

  // Hindi na kailangan magpalit (profile ay loaded at false ang flag) -> umalis dito
  if (profile && profile.must_change_password !== true) {
    return <Navigate to={profile.role === 'customer' ? '/' : '/admin/dashboard'} replace />;
  }



  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const problem = checkNewPassword(form.password, form.confirm);

    if (problem !== '') {
      setError(problem);
      return;
    }

    setLoading(true);

    try {
      await apiRequest('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ new_password: form.password }),
      });

      // Tagumpay: i-log-out at ibalik sa login para gamitin ang bagong password
      setFinished(true);
      await signOut();

      navigate('/admin/login', {
        replace: true,
        state: { message: 'Password changed. Please log in with your new password.' },
      });
    } catch (err) {
      setError(err.message || 'Could not change the password.');
      setLoading(false);
    }
  };



  return (
    <div
      className="min-h-screen w-full flex items-center justify-center relative overflow-hidden px-6 bg-cover bg-center"
      style={{ backgroundImage: `url(${bgStaffPortal})` }}
    >
      <div className="absolute inset-0 bg-navy-main/70" />

      <div className="relative z-10 w-full max-w-sm bg-navy-main/90 border border-navy-deep rounded-2xl p-8 shadow-softLg backdrop-blur-sm">

        <div className="flex flex-col items-center text-center mb-6">
          <img src={logo} alt="SkySurfers" className="h-14 w-auto mb-3" />
          <h1 className="text-white font-bold text-xl">Set your new password</h1>
          <p className="text-cyan-light text-sm mt-1">
            You are using a temporary password. Please choose your own. Only you will know it.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">

          <PasswordInput
            tone="dark" name="password" required placeholder="New password" autoComplete="new-password"
            value={form.password} onChange={handleChange}
          />

          <PasswordInput
            tone="dark" name="confirm" required placeholder="Confirm new password" autoComplete="new-password"
            value={form.confirm} onChange={handleChange}
          />

          <p className="text-xs text-cyan-light">
            At least {MIN_LENGTH} characters, with at least one letter and one number.
          </p>

          {error && (
            <p className="text-xs text-rose-300 bg-rose-950/50 border border-rose-900 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <Button type="submit" size="lg" loading={loading} className="w-full">
            Save New Password
          </Button>

        </form>

        <button
          type="button"
          onClick={async () => { await signOut(); navigate('/admin/login', { replace: true }); }}
          className="block mx-auto mt-5 text-xs text-cyan-light hover:text-white hover:underline"
        >
          Log out instead
        </button>

      </div>
    </div>
  );
}
