import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { supabase } from '../../services/supabaseClient';
import Button from '../../components/common/Button';
import PasswordInput from '../../components/common/PasswordInput';
import logo from '../../assets/branding/logo.png';
import { checkPasswordRule, PASSWORD_HINT } from '../../utils/passwordRules';



export default function ResetPasswordPage() {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const navigate = useNavigate();



  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    /* Same password rule as the server and Supabase */
    const passwordProblem = checkPasswordRule(password);

    if (passwordProblem) {
      setError(passwordProblem);
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setLoading(false);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    setSuccess(true);
    await supabase.auth.signOut();
    setTimeout(() => navigate('/login'), 2500);
  };



  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-cloud-50 px-6">
      <div className="w-full max-w-sm bg-white border border-cloud-200 rounded-2xl shadow-soft p-8">

        <div className="flex justify-center mb-6">
          <img src={logo} alt="SkySurfers Travel and Tours" className="h-14 w-auto" />
        </div>

        {success ? (
          <div className="text-center space-y-3">
            <h1 className="text-lg font-bold text-navy-main">Password updated</h1>
            <p className="text-sm text-ink-secondary">Redirecting you to log in with your new password…</p>
          </div>
        ) : (
          <>
            <h1 className="text-lg font-bold text-navy-main text-center mb-1">Set a new password</h1>

            <p className="text-sm text-ink-secondary text-center mb-6">
              Choose a new password for your account.
            </p>

            <form onSubmit={handleSubmit} className="space-y-4">

              <PasswordInput
                required placeholder="New password" autoComplete="new-password"
                value={password} onChange={(e) => setPassword(e.target.value)}
              />

              <PasswordInput
                required placeholder="Confirm new password" autoComplete="new-password"
                value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)}
              />

              <p className="text-[11px] text-ink-muted -mt-2">{PASSWORD_HINT}</p>

              {error && (
                <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                  {error}
                </p>
              )}

              <Button type="submit" size="lg" loading={loading} className="w-full">
                Update Password
              </Button>

            </form>

            <p className="text-center text-xs text-ink-muted mt-6">
              <Link to="/login" className="text-sky-primary font-medium hover:underline">
                Back to Log In
              </Link>
            </p>
          </>
        )}

      </div>
    </div>
  );
}
