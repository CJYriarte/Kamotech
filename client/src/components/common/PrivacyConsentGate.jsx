import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../services/supabaseClient';
import Button from './Button';
import { PRIVACY_POLICY_VERSION, RETENTION_YEARS } from '../../utils/privacy';



/*
  PrivacyConsentGate
  Shows a window on the customer pages when a logged-in customer has not
  accepted the CURRENT Privacy Policy yet. This is for:
    - customers who signed up before the policy existed
    - customers who signed in with Google
    - everyone, when the policy version changes

  The customer must accept to continue, or log out.
  The acceptance is saved by a database function (accept_privacy_policy),
  which writes the time of the SERVER, not the time of the browser.
*/
export default function PrivacyConsentGate() {
  const { user, profile, refreshProfile, signOut } = useAuth();
  const [agreed, setAgreed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  /* Only for a logged-in customer with a loaded profile */
  if (!user || !profile) {
    return null;
  }

  if (profile.role !== 'customer') {
    return null;
  }

  /*
    Safety: if the profile has no privacy_consent_at field at all, the
    database change (SQL file 24) is not installed yet. Then we do not
    block the customer, because the Accept button could not work.
    (An empty field is null. A missing field is undefined.)
  */
  if (profile.privacy_consent_at === undefined) {
    return null;
  }

  /* Already accepted the current version */
  if (profile.privacy_consent_at && profile.privacy_policy_version === PRIVACY_POLICY_VERSION) {
    return null;
  }



  const handleAccept = async () => {
    if (!agreed) {
      return;
    }

    setError('');
    setSaving(true);

    const result = await supabase.rpc('accept_privacy_policy', {
      p_version: PRIVACY_POLICY_VERSION,
    });

    if (result.error) {
      setError('We could not save your answer. Please try again.');
      setSaving(false);
      return;
    }

    await refreshProfile();
    setSaving(false);
  };



  return (
    <div className="fixed inset-0 z-[100] bg-navy-main/70 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-softLg p-6">

        <h2 className="text-xl font-bold text-navy-main mb-2">Our Privacy Policy</h2>

        <p className="text-sm text-ink-secondary mb-3">
          We keep your name, contact details, bookings, payments and travel documents so we can
          book your trips. We keep them for {RETENTION_YEARS} years after your last booking.
          Only the people who need them for their work can see them.
        </p>

        <p className="text-sm text-ink-secondary mb-4">
          Please read the full{' '}
          <Link to="/privacy" target="_blank" className="text-sky-primary font-medium hover:underline">
            Privacy Policy
          </Link>
          {' '}to continue.
        </p>

        <label className="flex items-start gap-2 text-sm text-ink-primary mb-4 cursor-pointer">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            className="mt-1"
          />
          <span>I have read and I agree to the Privacy Policy.</span>
        </label>

        {error && (
          <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 mb-3">
            {error}
          </p>
        )}

        <div className="flex gap-3">
          <Button type="button" onClick={handleAccept} disabled={!agreed} loading={saving} className="flex-1">
            Accept and continue
          </Button>

          <Button type="button" variant="dangerOutline" onClick={signOut} className="flex-1">
            Log out
          </Button>
        </div>

      </div>
    </div>
  );
}
