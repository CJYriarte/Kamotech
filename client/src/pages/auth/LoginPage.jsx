import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Mail, User, Phone, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import Button from '../../components/common/Button';
import PasswordInput from '../../components/common/PasswordInput';
import { COUNTRY_CODES } from '../../utils/countryCodes';
import logo from '../../assets/branding/logo.png';
import bgLogin from '../../assets/branding/bg-login.png';
import { checkPasswordRule, PASSWORD_HINT } from '../../utils/passwordRules';
import { checkNameParts, cleanName } from '../../utils/nameRules';
import { PRIVACY_POLICY_VERSION } from '../../utils/privacy';



const highlights = [
  'Visa Assistance',
  'Cruise Tours',
  'Hotel Booking',
  '24/7 AI Travel Assistant',
];

const inputClass =
  'w-full pl-10 pr-3 py-3 rounded-lg border border-cyan-pale text-sm text-ink-primary placeholder-ink-muted focus:outline-none focus:ring-2 focus:ring-sky-primary';



// Turns "+63" and "0917 123 4567" into "+639171234567".
const buildContactNumber = (countryCode, rawNumber) => {
  const digits = rawNumber.replace(/\D/g, '').replace(/^0+/, '');
  return `${countryCode}${digits}`;
};



// Returns an error message, or '' when the number looks fine.
const checkPhone = (countryCode, rawNumber) => {
  const digits = rawNumber.replace(/\D/g, '').replace(/^0+/, '');

  if (countryCode === '+63') {
    return /^9\d{9}$/.test(digits) ? '' : 'Enter a valid Philippine mobile number, like 0917 123 4567.';
  }

  return digits.length >= 6 && digits.length <= 14 ? '' : 'Enter a valid mobile number.';
};



export default function LoginPage() {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({
    email: '', password: '', confirmPassword: '', firstName: '', middleName: '', lastName: '', countryCode: '+63', phone: '',
  });
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const { signIn, signUp, signInWithGoogle } = useAuth();
  const navigate = useNavigate();



  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };



  const switchMode = (next) => {
    setMode(next);
    setError('');
  };



  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (mode === 'signup') {
      /* First name and last name are required. Middle name is optional. */
      const nameProblem = checkNameParts(form.firstName, form.middleName, form.lastName);

      if (nameProblem) {
        setError(nameProblem);
        return;
      }

      const phoneProblem = checkPhone(form.countryCode, form.phone);

      if (phoneProblem) {
        setError(phoneProblem);
        return;
      }

      /* Same password rule as the server and Supabase */
      const passwordProblem = checkPasswordRule(form.password);

      if (passwordProblem) {
        setError(passwordProblem);
        return;
      }

      if (form.password !== form.confirmPassword) {
        setError('Passwords do not match.');
        return;
      }

      /* The person must agree to the Privacy Policy (Data Privacy Act) */
      if (!privacyAccepted) {
        setError('Please agree to the Privacy Policy to create your account.');
        return;
      }
    }

    setLoading(true);

    try {
      if (mode === 'login') {
        await signIn(form.email, form.password);
      } else {
        await signUp(
          form.email,
          form.password,
          cleanName(form.firstName),
          cleanName(form.middleName),
          cleanName(form.lastName),
          buildContactNumber(form.countryCode, form.phone),
          PRIVACY_POLICY_VERSION
        );
      }

      navigate('/');
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };



  const handleGoogle = async () => {
    setError('');

    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err.message || 'Google sign-in failed.');
    }
  };



  return (
    <div className="min-h-screen w-full flex bg-white">

      {/* ---------- Left: photo panel ---------- */}
      <div
        className="hidden lg:flex lg:w-1/2 relative text-white flex-col p-12 bg-cover bg-center"
        style={{ backgroundImage: `url(${bgLogin})` }}
      >
        <div className="absolute inset-0 bg-gradient-to-t from-navy-main/85 via-navy-main/30 to-transparent" />

        {/* The logo is part of the photo, so keep this space clear for it */}
        <div className="relative z-10 min-h-[32vh] flex-1" />

        <div className="relative z-10">

          <h1 className="text-3xl xl:text-4xl font-black leading-tight mb-3">
            Explore More.<br />Fly High.
          </h1>

          <p className="text-white/90 max-w-sm text-sm mb-5">
            Your journey, our passion. Handcrafted travel packages, real support,
            and an AI assistant that's with you every step of the way.
          </p>

          <ul className="grid grid-cols-2 gap-x-4 gap-y-2 max-w-md mb-6">
            {highlights.map((item) => (
              <li key={item} className="flex items-center gap-2 text-sm font-medium">
                <ShieldCheck className="w-4 h-4 text-gold shrink-0" />
                {item}
              </li>
            ))}
          </ul>

          <p className="text-xs text-white/70">
            © {new Date().getFullYear()} SkySurfers Travel and Tours
          </p>

        </div>
      </div>



      {/* ---------- Right: form ---------- */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-sm">

          <div className="lg:hidden flex items-center justify-center mb-8">
            <img src={logo} alt="SkySurfers Travel and Tours" className="h-14 w-auto" />
          </div>

          <h2 className="text-2xl font-bold text-navy-main mb-1">
            {mode === 'login' ? 'Welcome back' : 'Create your account'}
          </h2>

          <p className="text-sm text-ink-secondary mb-6">
            {mode === 'login' ? 'Log in to manage your bookings.' : 'Book trips and track your payments in one place.'}
          </p>



          <div className="flex bg-cloud-100 rounded-lg p-1 mb-6">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`flex-1 py-2 text-sm font-semibold rounded-md transition-all ${
                mode === 'login' ? 'bg-white text-sky-primary shadow-soft' : 'text-ink-secondary'
              }`}
            >
              Log In
            </button>

            <button
              type="button"
              onClick={() => switchMode('signup')}
              className={`flex-1 py-2 text-sm font-semibold rounded-md transition-all ${
                mode === 'signup' ? 'bg-white text-sky-primary shadow-soft' : 'text-ink-secondary'
              }`}
            >
              Sign Up
            </button>
          </div>



          <form onSubmit={handleSubmit} className="space-y-4">

            {mode === 'signup' && (
              <>
                <div className="relative">
                  <User className="absolute left-3 top-3.5 w-4 h-4 text-ink-muted" />
                  <input
                    name="firstName" required placeholder="First Name" autoComplete="given-name"
                    maxLength={50}
                    value={form.firstName} onChange={handleChange}
                    className={inputClass}
                  />
                </div>

                <div className="relative">
                  <User className="absolute left-3 top-3.5 w-4 h-4 text-ink-muted" />
                  <input
                    name="middleName" placeholder="Middle Name (optional)" autoComplete="additional-name"
                    maxLength={50}
                    value={form.middleName} onChange={handleChange}
                    className={inputClass}
                  />
                </div>

                <div className="relative">
                  <User className="absolute left-3 top-3.5 w-4 h-4 text-ink-muted" />
                  <input
                    name="lastName" required placeholder="Last Name" autoComplete="family-name"
                    maxLength={50}
                    value={form.lastName} onChange={handleChange}
                    className={inputClass}
                  />
                </div>

                <p className="text-[11px] text-ink-muted -mt-2">
                  Leave the middle name empty if you do not have one.
                </p>

                <div>
                  <div className="flex gap-2">

                    <select
                      name="countryCode"
                      value={form.countryCode}
                      onChange={handleChange}
                      aria-label="Country code"
                      className="w-28 shrink-0 px-2 py-3 rounded-lg border border-cyan-pale text-sm text-ink-primary bg-white focus:outline-none focus:ring-2 focus:ring-sky-primary"
                    >
                      {COUNTRY_CODES.map((c) => (
                        <option key={c.code + c.name} value={c.code}>
                          {c.code} {c.name}
                        </option>
                      ))}
                    </select>

                    <div className="relative flex-1 min-w-0">
                      <Phone className="absolute left-3 top-3.5 w-4 h-4 text-ink-muted" />
                      <input
                        name="phone" required inputMode="tel" autoComplete="tel-national"
                        placeholder={form.countryCode === '+63' ? '917 123 4567' : 'Mobile number'}
                        value={form.phone} onChange={handleChange}
                        className={inputClass}
                      />
                    </div>

                  </div>

                  <p className="text-[11px] text-ink-muted mt-1">
                    {form.countryCode === '+63'
                      ? 'Philippine number: we will mark your account as local.'
                      : 'Other countries are marked as international.'}
                  </p>
                </div>
              </>
            )}



            <div className="relative">
              <Mail className="absolute left-3 top-3.5 w-4 h-4 text-ink-muted" />
              <input
                type="email" name="email" required placeholder="Email" autoComplete="email"
                value={form.email} onChange={handleChange}
                className={inputClass}
              />
            </div>

            <PasswordInput
              name="password" required placeholder="Password"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={form.password} onChange={handleChange}
            />

            {mode === 'signup' && (
              <>
                <PasswordInput
                  name="confirmPassword" required placeholder="Confirm Password" autoComplete="new-password"
                  value={form.confirmPassword} onChange={handleChange}
                />

                <p className="text-[11px] text-ink-muted -mt-2">{PASSWORD_HINT}</p>

                <label className="flex items-start gap-2 text-xs text-ink-secondary cursor-pointer">
                  <input
                    type="checkbox"
                    name="privacyAccepted"
                    checked={privacyAccepted}
                    onChange={(e) => setPrivacyAccepted(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    I have read and I agree to the{' '}
                    <Link to="/privacy" target="_blank" className="text-sky-primary font-medium hover:underline">
                      Privacy Policy
                    </Link>
                    . I understand how my personal information is used.
                  </span>
                </label>
              </>
            )}

            {mode === 'login' && (
              <div className="text-right">
                <Link to="/forgot-password" className="text-xs text-sky-primary font-medium hover:underline">
                  Forgot Password?
                </Link>
              </div>
            )}

            {error && (
              <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                {error}
              </p>
            )}

            <Button type="submit" size="lg" loading={loading} className="w-full">
              {mode === 'login' ? 'Log In' : 'Create Account'}
            </Button>

            {mode === 'login' && (
              <p className="text-[11px] text-ink-muted text-center">
                By logging in, you agree to our{' '}
                <Link to="/privacy" target="_blank" className="text-sky-primary hover:underline">
                  Privacy Policy
                </Link>
                .
              </p>
            )}

          </form>



          <div className="flex items-center gap-3 my-6">
            <div className="flex-1 h-px bg-cyan-pale" />
            <span className="text-xs text-ink-muted">or continue with</span>
            <div className="flex-1 h-px bg-cyan-pale" />
          </div>

          <Button type="button" variant="neutral" size="lg" onClick={handleGoogle} className="w-full">
            Continue with Google
          </Button>

          <p className="text-[11px] text-ink-muted text-center mt-2">
            By continuing with Google, you agree to our{' '}
            <Link to="/privacy" target="_blank" className="text-sky-primary hover:underline">
              Privacy Policy
            </Link>
            .
          </p>

          <p className="text-center text-xs text-ink-muted mt-8">
            Staff member?{' '}
            <Link to="/admin/login" className="text-sky-primary font-medium hover:underline">
              Sign in to the Staff Portal
            </Link>
          </p>

        </div>
      </div>

    </div>
  );
}
