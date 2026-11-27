import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { MapPin, Calendar, Users, Lock } from 'lucide-react';
import { supabase } from '../../services/supabaseClient';
import Button from '../../components/common/Button';
import TravelerForm, { normalizeTravelers } from '../../components/customer/TravelerForm';
import { firstTravelerProblem, isInternationalPackage } from '../../utils/travelerDocs';
import { formatPeso, formatDate, getImages } from '../../utils/packageHelpers';



const inputClass =
  'w-full px-3 py-2.5 rounded-lg border border-cloud-200 bg-white text-sm text-ink-primary placeholder-ink-muted focus:outline-none focus:ring-2 focus:ring-sky-primary';



// Customers can edit traveler details and special requests only.
// Changing the date, number of travelers or price moves slots and money,
// so that stays a cancel-and-rebook, or a staff action.
export default function EditBookingPage() {
  const { bookingId } = useParams();
  const navigate = useNavigate();

  const [booking, setBooking] = useState(null);
  const [travelers, setTravelers] = useState([]);
  const [specialRequests, setSpecialRequests] = useState('');
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');



  useEffect(() => { loadBooking(); window.scrollTo(0, 0); }, [bookingId]);



  const loadBooking = async () => {
    setLoading(true);

    const { data } = await supabase
      .from('bookings')
      .select('*, packages(title, destination, category, travel_scope, duration_days, images)')
      .eq('id', bookingId)
      .maybeSingle();

    if (!data) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    setBooking(data);
    setTravelers(normalizeTravelers(data.travelers, data.pax_count));
    setSpecialRequests(data.special_requests || '');
    setLoading(false);
  };



  // Lalabas ba ng bansa? (itinakda ng admin sa package: travel_scope)
  const isInternational = isInternationalPackage(booking?.packages);
  const editable = booking && ['pending', 'confirmed'].includes(booking.booking_status);



  const handleSave = async () => {
    setError('');

    const problem = firstTravelerProblem(travelers, isInternational, booking.travel_date);

    if (problem) {
      setError(problem);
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

    navigate('/dashboard', { state: { notice: 'Your booking details were updated.' } });
  };



  if (loading) {
    return <div className="max-w-5xl mx-auto py-20 text-center text-sm text-ink-secondary">Loading booking…</div>;
  }

  if (notFound || !booking) {
    return (
      <div className="max-w-5xl mx-auto py-20 text-center">
        <h1 className="text-2xl font-bold text-navy-main mb-2">Booking not found</h1>
        <Link to="/dashboard" className="text-sky-primary font-semibold hover:underline">← Back to my bookings</Link>
      </div>
    );
  }



  const pkg = booking.packages;
  const cover = pkg ? getImages(pkg)[0] : null;



  return (
    <div className="max-w-6xl mx-auto pb-28">

      <nav className="text-sm text-ink-secondary mb-4">
        <Link to="/dashboard" className="hover:text-sky-primary">My bookings</Link>
        <span className="mx-2 text-ink-muted">/</span>
        <span className="text-ink-muted">Edit booking</span>
      </nav>

      <h1 className="text-2xl font-bold text-navy-main mb-6">Edit booking details</h1>



      {!editable && (
        <p className="mb-6 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-4 py-3">
          This booking is {booking.booking_status}, so it can no longer be edited.
        </p>
      )}



      <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-6 items-start">

        {/* ---------- Left: what can be edited ---------- */}
        <div className="space-y-5">

          <section className="bg-white border border-cloud-200 rounded-2xl p-5 sm:p-6">
            <h2 className="text-lg font-bold text-navy-main mb-4">Traveler information</h2>

            <fieldset disabled={!editable}>
              <TravelerForm travelers={travelers} isInternational={isInternational} travelDate={booking?.travel_date} onChange={setTravelers} />
            </fieldset>
          </section>



          <section className="bg-white border border-cloud-200 rounded-2xl p-5 sm:p-6">
            <h2 className="text-lg font-bold text-navy-main mb-4">Special requests</h2>

            <textarea
              rows={4}
              disabled={!editable}
              value={specialRequests}
              onChange={(e) => setSpecialRequests(e.target.value)}
              placeholder="Dietary needs, mobility assistance, celebrations… (optional)"
              className={inputClass}
            />
          </section>

        </div>



        {/* ---------- Right: what is fixed ---------- */}
        <aside className="lg:sticky lg:top-28 bg-white border border-cloud-200 rounded-2xl overflow-hidden shadow-soft">

          <div className="aspect-[16/9] bg-cloud-100">
            {cover ? (
              <img src={cover} alt={pkg?.title} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-sky-primary/25 via-cloud-100 to-cyan-pale" />
            )}
          </div>

          <div className="p-5 space-y-3 text-sm">

            <div>
              <h2 className="font-bold text-ink-primary leading-snug">{pkg?.title}</h2>
              <p className="flex items-center gap-1 text-xs text-ink-muted mt-1"><MapPin className="w-3.5 h-3.5" /> {pkg?.destination}</p>
            </div>

            <div className="pt-3 border-t border-cloud-200 space-y-2 text-ink-secondary">
              <p className="flex items-center gap-2"><Calendar className="w-4 h-4 text-ink-muted" /> {formatDate(booking.travel_date)}</p>
              <p className="flex items-center gap-2"><Users className="w-4 h-4 text-ink-muted" /> {booking.pax_count} traveler{booking.pax_count === 1 ? '' : 's'}</p>
            </div>

            <div className="flex justify-between items-end pt-3 border-t border-cloud-200">
              <span className="font-bold text-ink-primary">Total</span>
              <span className="text-xl font-black text-ink-primary">{formatPeso(booking.total_amount)}</span>
            </div>

            <p className="flex items-start gap-2 text-xs text-ink-muted bg-cloud-50 border border-cyan-pale rounded-lg px-3 py-2">
              <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              The date, number of travelers and price can't be changed here. To change them, cancel this booking and book again, or contact our team.
            </p>

          </div>

        </aside>

      </div>



      {/* Save bar: always visible */}
      <div className="fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-cloud-200 px-4 py-3">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">

          <div className="min-w-0 flex-1">
            {error && <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">{error}</p>}
          </div>

          <div className="flex gap-2">
            <Button variant="neutral" onClick={() => navigate('/dashboard')}>Cancel</Button>
            <Button loading={saving} disabled={!editable} onClick={handleSave}>Save changes</Button>
          </div>

        </div>
      </div>

    </div>
  );
}