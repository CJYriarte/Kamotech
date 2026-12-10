import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { User, Phone, Mail, Shield } from 'lucide-react';
import { supabase } from '../../services/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import Button from '../../components/common/Button';
import PasswordInput from '../../components/common/PasswordInput';
import { checkNameParts, cleanName } from '../../utils/nameRules';
import { checkPasswordRule, PASSWORD_HINT } from '../../utils/passwordRules';



/*
  CHANGED (stepL) - what is new in this file:
  1. The name has three boxes now: First, Middle (optional), Last.
  2. The names and the contact number are saved by the database function
     update_my_profile (SQL file 25). The database checks everything again.
  3. The contact number is checked before it is sent.
  4. The password uses the same rule as the rest of the website
     (passwordRules.js). Before, this page only asked for 6 characters.
  5. The role names are the three roles we use now.
  6. The save buttons are blue (positive action) and use the Button component.
  7. A small Privacy section (shows if the Privacy Policy was accepted).
*/



/* CHANGED (stepL): only the three roles we use now */
const ROLE_LABELS = {
  customer: 'Customer',
  csr: 'CSR',
  admin: 'Admin',
};

const inputClass =
  'w-full pl-10 pr-3 py-3 rounded-lg border border-cyan-pale text-sm focus:outline-none focus:ring-2 focus:ring-sky-primary';

const plainInputClass =
  'w-full px-3 py-3 rounded-lg border border-cyan-pale text-sm focus:outline-none focus:ring-2 focus:ring-sky-primary';



/*
  CHANGED (stepL): check the contact number.
  Returns '' when it is fine, or a message.
  It can be empty. If it is not empty: an optional + at the start, then
  7 to 15 digits. Spaces, dashes and brackets are allowed (they are ignored).
  The database checks the same rule.
*/
function checkContact(text) {
  let cleaned = '';

  for (let i = 0; i < text.length; i++) {
    const character = text.charAt(i);

    if (character !== ' ' && character !== '-' && character !== '(' && character !== ')') {
      cleaned = cleaned + character;
    }
  }

  if (cleaned === '') {
    return '';
  }

  let digits = cleaned;

  if (digits.charAt(0) === '+') {
    digits = digits.substring(1);
  }

  for (let i = 0; i < digits.length; i++) {
    const character = digits.charAt(i);

    if (character < '0' || character > '9') {
      return 'The contact number can only have digits, spaces, dashes and brackets (and + at the start).';
    }
  }

  if (digits.length < 7 || digits.length > 15) {
    return 'The contact number must have 7 to 15 digits.';
  }

  return '';
}



export default function ProfileSettingsPage() {
  const { user, profile, refreshProfile } = useAuth();

  /* CHANGED (stepL): three name boxes instead of one full name box */
  const [firstName, setFirstName] = useState(profile?.first_name || '');
  const [middleName, setMiddleName] = useState(profile?.middle_name || '');
  const [lastName, setLastName] = useState(profile?.last_name || '');
  const [contactNumber, setContactNumber] = useState(profile?.contact_number || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');
  const [profileError, setProfileError] = useState('');

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState('');
  const [passwordError, setPasswordError] = useState('');



  /* True when this account has no first and last name saved yet (old accounts, Google, staff) */
  const namesNotSavedYet = !profile?.first_name || !profile?.last_name;



  const handleSaveProfile = async (e) => {
    e.preventDefault();

    if (savingProfile) {
      return;
    }

    setProfileError('');
    setProfileMsg('');

    /* CHANGED (stepL): clean and check the values before sending them */
    const cleanFirst = cleanName(firstName);
    const cleanMiddle = cleanName(middleName);
    const cleanLast = cleanName(lastName);

    const nameProblem = checkNameParts(cleanFirst, cleanMiddle, cleanLast);

    if (nameProblem !== '') {
      setProfileError(nameProblem);
      return;
    }

    const contactProblem = checkContact(contactNumber);

    if (contactProblem !== '') {
      setProfileError(contactProblem);
      return;
    }

    setSavingProfile(true);

    /* CHANGED (stepL): the database function saves everything together and checks it again */
    const { error } = await supabase.rpc('update_my_profile', {
      p_first: cleanFirst,
      p_middle: cleanMiddle,
      p_last: cleanLast,
      p_contact: contactNumber,
    });

    setSavingProfile(false);

    if (error) {
      /* Our own messages (P0001) are safe to show. Other errors get a general message. */
      if (error.code === 'P0001') {
        setProfileError(error.message);
      } else {
        setProfileError('We could not save your profile. Please try again.');
      }

      return;
    }

    await refreshProfile();
    setProfileMsg('Profile updated.');
  };



  const handleChangePassword = async (e) => {
    e.preventDefault();

    if (savingPassword) {
      return;
    }

    setPasswordError('');
    setPasswordMsg('');

    /* CHANGED (stepL): the same password rule as the whole website (8 characters, lower, upper, number) */
    const passwordProblem = checkPasswordRule(newPassword);

    if (passwordProblem !== '') {
      setPasswordError(passwordProblem);
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError('Passwords do not match.');
      return;
    }

    setSavingPassword(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setSavingPassword(false);

    if (error) {
      setPasswordError(error.message);
      return;
    }

    setNewPassword('');
    setConfirmPassword('');
    setPasswordMsg('Password updated.');
  };



  /* CHANGED (stepL): text for the Privacy section */
  let privacyText = 'Not accepted yet.';

  if (profile?.privacy_consent_at) {
    privacyText =
      'Accepted on ' + new Date(profile.privacy_consent_at).toLocaleDateString() +
      (profile.privacy_policy_version ? ' (version ' + profile.privacy_policy_version + ')' : '') + '.';
  }



  return (
    <div className="profile-page max-w-2xl mx-auto py-4 space-y-6">

      <div>
        <h1 className="text-2xl font-bold text-navy-main">Profile Settings</h1>
        <p className="text-ink-secondary text-sm mt-1">Manage your personal information and password.</p>
      </div>

      <div className="bg-white border border-cyan-pale rounded-xl p-6 shadow-soft">
        <h2 className="font-bold text-navy-main mb-4">Profile Information</h2>

        <form onSubmit={handleSaveProfile} className="space-y-4">

          {/* CHANGED (stepL): note for accounts that have only a full name saved */}
          {namesNotSavedYet && (
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              Your name is saved as: <strong>{profile?.full_name || '-'}</strong>. Please enter it as
              first name, middle name (if you have one) and last name, then save.
            </p>
          )}

          {/* CHANGED (stepL): three name boxes */}
          <div className="relative">
            <User className="absolute left-3 top-3.5 w-4 h-4 text-ink-muted" />
            <input
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              required
              maxLength={50}
              autoComplete="given-name"
              aria-label="First Name" placeholder="First Name"
              className={inputClass}
            />
          </div>

          <input
            value={middleName}
            onChange={(e) => setMiddleName(e.target.value)}
            maxLength={50}
            autoComplete="additional-name"
            aria-label="Middle Name (optional)" placeholder="Middle Name (optional)"
            className={plainInputClass}
          />

          <input
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            required
            maxLength={50}
            autoComplete="family-name"
            aria-label="Last Name" placeholder="Last Name"
            className={plainInputClass}
          />

          <div className="relative">
            <Phone className="absolute left-3 top-3.5 w-4 h-4 text-ink-muted" />
            <input
              value={contactNumber}
              onChange={(e) => setContactNumber(e.target.value)}
              maxLength={30}
              inputMode="tel"
              aria-label="Contact Number" placeholder="Contact Number"
              className={inputClass}
            />
          </div>

          <div className="relative">
            <Mail className="absolute left-3 top-3.5 w-4 h-4 text-ink-muted" />
            <input
              aria-label="Email" value={user?.email || ''}
              disabled
              className="w-full pl-10 pr-3 py-3 rounded-lg border border-cyan-pale bg-cloud-50 text-ink-muted text-sm cursor-not-allowed"
            />
          </div>

          <div className="relative">
            <Shield className="absolute left-3 top-3.5 w-4 h-4 text-ink-muted" />
            <input
              aria-label="Account role" value={ROLE_LABELS[profile?.role] || profile?.role || ''}
              disabled
              className="w-full pl-10 pr-3 py-3 rounded-lg border border-cyan-pale bg-cloud-50 text-ink-muted text-sm cursor-not-allowed"
            />
          </div>

          {profileError && (
            <p className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">{profileError}</p>
          )}
          {profileMsg && (
            <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">{profileMsg}</p>
          )}

          {/* CHANGED (stepL): blue Button component (positive action) */}
          <Button type="submit" loading={savingProfile}>Save Changes</Button>

        </form>
      </div>

      <div className="bg-white border border-cyan-pale rounded-xl p-6 shadow-soft">
        <h2 className="font-bold text-navy-main mb-4">Change Password</h2>

        <form onSubmit={handleChangePassword} className="space-y-4">

          {/* CHANGED (stepL): PasswordInput (show / hide eye) and the password hint */}
          <PasswordInput
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
            maxLength={72}
            autoComplete="new-password"
            placeholder="New Password"
          />

          <PasswordInput
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
            maxLength={72}
            autoComplete="new-password"
            placeholder="Confirm New Password"
          />

          <p className="text-xs text-ink-muted">{PASSWORD_HINT}</p>

          {passwordError && (
            <p className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">{passwordError}</p>
          )}
          {passwordMsg && (
            <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">{passwordMsg}</p>
          )}

          <Button type="submit" loading={savingPassword}>Update Password</Button>

        </form>
      </div>

      {/* CHANGED (stepL): NEW Privacy section */}
      <div className="bg-white border border-cyan-pale rounded-xl p-6 shadow-soft">
        <h2 className="font-bold text-navy-main mb-2">Privacy</h2>

        <p className="text-sm text-ink-secondary">
          Privacy Policy: {privacyText}{' '}
          <Link to="/privacy" className="text-sky-primary font-medium hover:underline">Read the Privacy Policy</Link>
        </p>
      </div>

    </div>
  );
}
