import React, { useState } from 'react';
import { User, Phone, Mail, Shield, Lock } from 'lucide-react';
import { supabase } from '../../services/supabaseClient';
import { useAuth } from '../../context/AuthContext';


const ROLE_LABELS = {
  customer: 'Customer',
  junior_csr: 'Junior CSR',
  senior_csr: 'Senior CSR',
  tour_coordinator: 'Tour Coordinator',
  tour_guide: 'Tour Guide',
  admin: 'Admin',
};


export default function ProfileSettingsPage() {
  const { user, profile, refreshProfile } = useAuth();

  const [fullName, setFullName] = useState(profile?.full_name || '');
  const [contactNumber, setContactNumber] = useState(profile?.contact_number || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');
  const [profileError, setProfileError] = useState('');

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState('');
  const [passwordError, setPasswordError] = useState('');

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setProfileError('');
    setProfileMsg('');
    setSavingProfile(true);

    const { error } = await supabase
      .from('profiles')
      .update({ full_name: fullName, contact_number: contactNumber })
      .eq('id', user.id);

    setSavingProfile(false);

    if (error) {
      setProfileError(error.message);
      return;
    }

    await refreshProfile();
    setProfileMsg('Profile updated.');
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPasswordError('');
    setPasswordMsg('');

    if (newPassword.length < 6) {
      setPasswordError('Password must be at least 6 characters.');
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

  return (
    <div className="max-w-2xl mx-auto px-4 py-10 space-y-8">

      <div>
        <h1 className="text-2xl font-bold text-navy-main">Profile Settings</h1>
        <p className="text-ink-secondary text-sm mt-1">Manage your personal information and password.</p>
      </div>

      <div className="bg-white border border-cyan-pale rounded-xl p-6 shadow-soft">
        <h2 className="font-bold text-navy-main mb-4">Profile Information</h2>

        <form onSubmit={handleSaveProfile} className="space-y-4">

          <div className="relative">
            <User className="absolute left-3 top-3.5 w-4 h-4 text-ink-muted" />
            <input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
              placeholder="Full Name"
              className="w-full pl-10 pr-3 py-3 rounded-lg border border-cyan-pale text-sm focus:outline-none focus:ring-2 focus:ring-sky-primary"
            />
          </div>

          <div className="relative">
            <Phone className="absolute left-3 top-3.5 w-4 h-4 text-ink-muted" />
            <input
              value={contactNumber}
              onChange={(e) => setContactNumber(e.target.value)}
              placeholder="Contact Number"
              className="w-full pl-10 pr-3 py-3 rounded-lg border border-cyan-pale text-sm focus:outline-none focus:ring-2 focus:ring-sky-primary"
            />
          </div>

          <div className="relative">
            <Mail className="absolute left-3 top-3.5 w-4 h-4 text-ink-muted" />
            <input
              value={user?.email || ''}
              disabled
              className="w-full pl-10 pr-3 py-3 rounded-lg border border-cyan-pale bg-cloud-50 text-ink-muted text-sm cursor-not-allowed"
            />
          </div>

          <div className="relative">
            <Shield className="absolute left-3 top-3.5 w-4 h-4 text-ink-muted" />
            <input
              value={ROLE_LABELS[profile?.role] || profile?.role || ''}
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

          <button
            type="submit"
            disabled={savingProfile}
            className="px-5 py-2.5 rounded-lg text-sm font-semibold bg-brand-red hover:bg-brand-redDeep text-white disabled:opacity-60"
          >
            {savingProfile ? 'Saving…' : 'Save Changes'}
          </button>

        </form>
      </div>

      <div className="bg-white border border-cyan-pale rounded-xl p-6 shadow-soft">
        <h2 className="font-bold text-navy-main mb-4">Change Password</h2>

        <form onSubmit={handleChangePassword} className="space-y-4">

          <div className="relative">
            <Lock className="absolute left-3 top-3.5 w-4 h-4 text-ink-muted" />
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              placeholder="New Password"
              className="w-full pl-10 pr-3 py-3 rounded-lg border border-cyan-pale text-sm focus:outline-none focus:ring-2 focus:ring-sky-primary"
            />
          </div>

          <div className="relative">
            <Lock className="absolute left-3 top-3.5 w-4 h-4 text-ink-muted" />
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              placeholder="Confirm New Password"
              className="w-full pl-10 pr-3 py-3 rounded-lg border border-cyan-pale text-sm focus:outline-none focus:ring-2 focus:ring-sky-primary"
            />
          </div>

          {passwordError && (
            <p className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">{passwordError}</p>
          )}
          {passwordMsg && (
            <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">{passwordMsg}</p>
          )}

          <button
            type="submit"
            disabled={savingPassword}
            className="px-5 py-2.5 rounded-lg text-sm font-semibold bg-brand-red hover:bg-brand-redDeep text-white disabled:opacity-60"
          >
            {savingPassword ? 'Updating…' : 'Update Password'}
          </button>

        </form>
      </div>

    </div>
  );
}