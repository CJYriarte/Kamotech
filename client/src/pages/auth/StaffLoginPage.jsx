import React, { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { Mail } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../services/supabaseClient';
import Button from '../../components/common/Button';
import PasswordInput from '../../components/common/PasswordInput';
import logo from '../../assets/branding/logo.png';
import bgStaffPortal from '../../assets/branding/bg-staff-portal.png';



export default function StaffLoginPage() {
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const { signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  // A message from another page (for example: "Password changed...")
  const infoMessage = location.state && location.state.message ? location.state.message : '';

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });



  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const result = await signIn(form.email, form.password);

      /*
        Look at the profile of the person who just logged in, to know if he
        must still change the temporary password. (He only reads his own
        profile. The database allows this.)
      */
      const userId = result && result.user ? result.user.id : null;
      let mustChange = false;

      if (userId) {
        const { data: profileRow } = await supabase
          .from('profiles')
          .select('must_change_password')
          .eq('id', userId)
          .maybeSingle();

        if (profileRow && profileRow.must_change_password === true) {
          mustChange = true;
        }
      }

      if (mustChange) {
        navigate('/change-password');
      } else {
        navigate('/admin/dashboard');
      }
    } catch (err) {
      setError(err.message || 'Invalid staff credentials.');
    } finally {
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

        <div className="flex flex-col items-center text-center mb-8">
          <img src={logo} alt="SkySurfers" className="h-16 w-auto mb-3" />
          <h1 className="text-white font-bold text-xl">SkySurfers Portal</h1>
          <p className="text-cyan-light text-sm mt-1">Sign in to manage the system</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">

          {infoMessage && (
            <p className="text-xs text-emerald-200 bg-emerald-950/50 border border-emerald-900 rounded-lg px-3 py-2">
              {infoMessage}
            </p>
          )}

          <div className="relative">
            <Mail className="absolute left-3 top-3.5 w-4 h-4 text-cyan-light" />
            <input
              type="email" name="email" required placeholder="Username / Email" autoComplete="username"
              value={form.email} onChange={handleChange}
              className="w-full pl-10 pr-3 py-3 rounded-lg bg-navy-deep border border-navy-deep text-white text-sm placeholder-cyan-light/60 focus:outline-none focus:ring-2 focus:ring-sky-primary"
            />
          </div>

          <PasswordInput
            tone="dark" name="password" required placeholder="Password" autoComplete="current-password"
            value={form.password} onChange={handleChange}
          />

          {error && (
            <p className="text-xs text-rose-300 bg-rose-950/50 border border-rose-900 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <Button type="submit" size="lg" loading={loading} className="w-full">
            Log In
          </Button>

        </form>

        <p className="text-center text-[11px] text-cyan-light/80 mt-4">
          Customer information is protected by the Data Privacy Act. Use it only for your work,
          and do not share it. See the{' '}
          <Link to="/privacy" target="_blank" className="text-white hover:underline">
            Privacy Policy
          </Link>
          .
        </p>

        <p className="text-center text-xs text-cyan-light mt-6">
          Not staff?{' '}
          <Link to="/login" className="text-white font-medium hover:underline">
            Go to customer login
          </Link>
        </p>

      </div>
    </div>
  );
}
