import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail } from 'lucide-react';
import { supabase } from '../../services/supabaseClient';
import Button from '../../components/common/Button';
import logo from '../../assets/branding/logo.png';



export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);



  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });

    setLoading(false);

    if (resetError) {
      setError(resetError.message);
      return;
    }

    setSent(true);
  };



  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-cloud-50 px-6">
      <div className="w-full max-w-sm bg-white border border-cloud-200 rounded-2xl shadow-soft p-8">

        <div className="flex justify-center mb-6">
          <img src={logo} alt="SkySurfers Travel and Tours" className="h-14 w-auto" />
        </div>

        {sent ? (
          <div className="text-center space-y-4">
            <h1 className="text-lg font-bold text-navy-main">Check your email</h1>
            <p className="text-sm text-ink-secondary">
              If an account exists for <span className="font-medium">{email}</span>, we've sent a link to reset your password.
            </p>
            <Link to="/login" className="text-sky-primary text-sm font-medium hover:underline">
              Back to Log In
            </Link>
          </div>
        ) : (
          <>
            <h1 className="text-lg font-bold text-navy-main text-center mb-1">Reset your password</h1>

            <p className="text-sm text-ink-secondary text-center mb-6">
              Enter the email associated with your account and we'll send you a reset link.
            </p>

            <form onSubmit={handleSubmit} className="space-y-4">

              <div className="relative">
                <Mail className="absolute left-3 top-3.5 w-4 h-4 text-ink-muted" />
                <input
                  type="email" required aria-label="Email" placeholder="Email" autoComplete="email"
                  value={email} onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-3 py-3 rounded-lg border border-cyan-pale text-sm focus:outline-none focus:ring-2 focus:ring-sky-primary"
                />
              </div>

              {error && (
                <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                  {error}
                </p>
              )}

              <Button type="submit" size="lg" loading={loading} className="w-full">
                Send Reset Link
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