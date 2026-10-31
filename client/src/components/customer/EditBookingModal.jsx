import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { supabase } from '../../services/supabaseClient';
import TravelerForm, { normalizeTravelers, travelersComplete } from './TravelerForm';



// Customers can edit traveler details and special requests only.
// (Changing date / number of travelers / price changes slots and money,
//  so that is a cancel-and-rebook, or a staff action.)
export default function EditBookingModal({ booking, onClose, onSaved }) {
  const [travelers, setTravelers] = useState([]);
  const [specialRequests, setSpecialRequests] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');



  useEffect(() => {
    if (!booking) return;

    setTravelers(normalizeTravelers(booking.travelers, booking.pax_count));
    setSpecialRequests(booking.special_requests || '');
    setError('');
    setSaving(false);
  }, [booking?.id]);



  const handleSave = async () => {
    setError('');

    if (!travelersComplete(travelers)) {
      setError('Please enter the full name of every traveler.');
      return;
    }

    setSaving(true);

    const { error: rpcError } = await supabase.rpc('update_booking_details', {
      p_booking_id: booking.id,
      p_travelers: travelers,
      p_special_requests: specialRequests.trim() || null,
    });

    setSaving(false);

    if (rpcError) {
      setError(rpcError.message);
      return;
    }

    onSaved();
  };



  if (!booking) return null;



  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-navy-main/50 backdrop-blur-sm">

      <div className="bg-white border border-cyan-pale rounded-2xl max-w-2xl w-full max-h-[92vh] overflow-y-auto shadow-softLg">

        <div className="sticky top-0 z-10 bg-white border-b border-cyan-pale px-6 py-4 flex items-start justify-between gap-4">

          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-sky-primary">Edit booking</p>
            <h2 className="text-lg font-bold text-navy-main">{booking.packages?.title || 'Your booking'}</h2>
          </div>

          <button onClick={onClose} className="p-2 rounded-full text-ink-secondary hover:text-brand-red transition-colors">
            <X className="w-5 h-5" />
          </button>

        </div>



        <div className="p-6 space-y-6">

          <p className="text-xs text-ink-muted bg-cloud-50 border border-cyan-pale rounded-lg px-3 py-2">
            You can update traveler details and special requests. To change the date or number of travelers,
            cancel this booking and book again, or contact our team.
          </p>

          <div>
            <h3 className="text-sm font-bold text-navy-main mb-3">Traveler details</h3>
            <TravelerForm travelers={travelers} onChange={setTravelers} />
          </div>

          <div>
            <label className="text-xs text-ink-muted block mb-1">Special requests (optional)</label>
            <textarea
              rows={3}
              value={specialRequests}
              onChange={(e) => setSpecialRequests(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-cyan-pale bg-white text-sm text-navy-main focus:outline-none focus:ring-2 focus:ring-sky-primary"
            />
          </div>

          {error && (
            <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">{error}</p>
          )}

        </div>



        <div className="sticky bottom-0 bg-white border-t border-cyan-pale px-6 py-4 flex items-center justify-end gap-3">

          <button
            onClick={onClose}
            className="px-4 py-2.5 rounded-lg border border-cyan-pale text-sm font-semibold text-ink-secondary hover:border-sky-primary"
          >
            Cancel
          </button>

          <button
            onClick={handleSave}
            disabled={saving}
            className="px-6 py-2.5 rounded-lg bg-brand-red hover:bg-brand-redDeep text-white font-bold text-sm disabled:opacity-60"
          >
            {saving ? 'Saving…' : 'Save changes'}
          </button>

        </div>

      </div>

    </div>
  );
}