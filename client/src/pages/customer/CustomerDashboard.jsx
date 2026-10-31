import React, { useEffect, useState } from 'react';
import { supabase } from '../../services/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { Calendar, MapPin, Users, Wallet, MessageCircleQuestion } from 'lucide-react';
import bgPackages from '../../assets/branding/bg-packages.png';
import AskQuestionModal from '../../components/customer/AskQuestionModal';
import InquiryThreadModal from '../../components/customer/InquiryThreadModal';
import EditBookingModal from '../../components/customer/EditBookingModal';
import { formatPeso, formatDate, localToday } from '../../utils/packageHelpers';



const BOOKING_STATUS_STYLES = {
  pending: 'bg-amber-100 text-amber-700',
  confirmed: 'bg-emerald-100 text-emerald-700',
  cancelled: 'bg-rose-100 text-rose-700',
  completed: 'bg-sky-100 text-sky-700',
};



const INSTALLMENT_STYLES = {
  verified: 'bg-emerald-100 text-emerald-700',
  submitted: 'bg-sky-100 text-sky-700',
  rejected: 'bg-rose-100 text-rose-700',
  overdue: 'bg-amber-100 text-amber-700',
  cancelled: 'bg-cloud-200 text-ink-muted line-through',
};



export default function CustomerDashboard() {
  const { profile } = useAuth();

  const [bookings, setBookings] = useState([]);
  const [installmentsByBooking, setInstallmentsByBooking] = useState({});
  const [loading, setLoading] = useState(true);
  const [showAskModal, setShowAskModal] = useState(false);
  const [inquiries, setInquiries] = useState([]);
  const [activeInquiry, setActiveInquiry] = useState(null);

  const [editTarget, setEditTarget] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState('');
  const [notice, setNotice] = useState('');



  useEffect(() => {
    fetchBookings();
    fetchInquiries();
  }, []);



  const fetchInquiries = async () => {
    const { data } = await supabase
      .from('inquiries')
      .select('*')
      .order('created_at', { ascending: false });
    setInquiries(data || []);
  };



  const fetchBookings = async () => {
    setLoading(true);

    const { data: bookingRows } = await supabase
      .from('bookings')
      .select('*, packages(title, destination, category, duration_days)')
      .order('created_at', { ascending: false });

    setBookings(bookingRows || []);

    if (bookingRows && bookingRows.length > 0) {
      const bookingIds = bookingRows.map((b) => b.id);

      const { data: installmentRows } = await supabase
        .from('payment_installments')
        .select('*')
        .in('booking_id', bookingIds)
        .order('installment_number', { ascending: true });

      const grouped = {};

      (installmentRows || []).forEach((inst) => {
        if (!grouped[inst.booking_id]) grouped[inst.booking_id] = [];
        grouped[inst.booking_id].push(inst);
      });

      setInstallmentsByBooking(grouped);
    }

    setLoading(false);
  };



  const today = localToday();

  const canChange = (booking) =>
    ['pending', 'confirmed'].includes(booking.booking_status);

  const canCancel = (booking) =>
    canChange(booking) && booking.travel_date > today;



  const handleCancel = async () => {
    if (!cancelTarget) return;

    setCancelling(true);
    setCancelError('');

    const { data, error } = await supabase.rpc('cancel_booking', {
      p_booking_id: cancelTarget.id,
    });

    setCancelling(false);

    if (error) {
      setCancelError(error.message);
      return;
    }

    setCancelTarget(null);

    setNotice(
      data?.verified_installments > 0
        ? 'Your booking was cancelled. You already paid part of it, so our team will contact you about your refund.'
        : 'Your booking was cancelled and your slots were released.'
    );

    fetchBookings();
  };



  const upcomingCount = bookings.filter((b) => b.travel_date >= today && b.booking_status !== 'cancelled').length;

  const pendingPaymentsCount = Object.values(installmentsByBooking)
    .flat()
    .filter((i) => i.status === 'pending' || i.status === 'submitted' || i.status === 'overdue').length;



  return (
    <div className="max-w-5xl mx-auto px-4 py-10">

      <div
        className="relative rounded-2xl overflow-hidden mb-8 bg-cover bg-center"
        style={{ backgroundImage: `url(${bgPackages})` }}
      >
        <div className="absolute inset-0 bg-gradient-to-r from-navy-main/70 via-navy-main/40 to-transparent" />

        <div className="relative z-10 px-8 py-12 flex items-end justify-between flex-wrap gap-4">

          <div>
            <h1 className="text-2xl font-bold text-white">Welcome back, {profile?.full_name || 'Traveler'} 👋</h1>
            <p className="text-white/90 text-sm mt-1">Ready for your next adventure?</p>
          </div>

          <button
            onClick={() => setShowAskModal(true)}
            className="flex items-center gap-2 bg-white hover:bg-cloud-100 text-navy-main font-semibold text-sm px-4 py-2.5 rounded-lg shadow-soft transition-colors"
          >
            <MessageCircleQuestion className="w-4 h-4 text-sky-primary" />
            Ask a Question
          </button>

        </div>
      </div>



      <AskQuestionModal
        open={showAskModal}
        onClose={() => {
          setShowAskModal(false);
          fetchInquiries();
        }}
      />

      <InquiryThreadModal inquiry={activeInquiry} onClose={() => { setActiveInquiry(null); fetchInquiries(); }} />

      <EditBookingModal
        booking={editTarget}
        onClose={() => setEditTarget(null)}
        onSaved={() => { setEditTarget(null); setNotice('Your booking details were updated.'); fetchBookings(); }}
      />



      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-10">

        <div className="bg-white border border-cyan-pale rounded-xl p-5 shadow-soft">
          <p className="text-xs text-ink-muted mb-1">Total Bookings</p>
          <p className="text-2xl font-bold text-navy-main">{bookings.length}</p>
        </div>

        <div className="bg-white border border-cyan-pale rounded-xl p-5 shadow-soft">
          <p className="text-xs text-ink-muted mb-1">Upcoming Trips</p>
          <p className="text-2xl font-bold text-navy-main">{upcomingCount}</p>
        </div>

        <div className="bg-white border border-cyan-pale rounded-xl p-5 shadow-soft">
          <p className="text-xs text-ink-muted mb-1">Pending Payments</p>
          <p className="text-2xl font-bold text-navy-main">{pendingPaymentsCount}</p>
        </div>

      </div>



      {inquiries.length > 0 && (
        <div className="mb-10">

          <h2 className="text-lg font-bold text-navy-main mb-4">My Inquiries</h2>

          <div className="space-y-3">
            {inquiries.map((inq) => (
              <button
                key={inq.id}
                onClick={() => setActiveInquiry(inq)}
                className="w-full text-left bg-white border border-cyan-pale rounded-xl p-4 shadow-soft hover:border-sky-primary transition-colors flex items-center justify-between gap-4"
              >
                <p className="text-sm text-ink-secondary line-clamp-1 flex-1">{inq.message}</p>

                <span
                  className={`text-xs font-semibold px-2.5 py-1 rounded-full capitalize shrink-0 ${
                    inq.status === 'resolved'
                      ? 'bg-emerald-100 text-emerald-700'
                      : inq.status === 'in_progress'
                      ? 'bg-sky-100 text-sky-700'
                      : 'bg-amber-100 text-amber-700'
                  }`}
                >
                  {inq.status.replace('_', ' ')}
                </span>
              </button>
            ))}
          </div>

        </div>
      )}



      <h2 className="text-lg font-bold text-navy-main mb-4">My Bookings</h2>

      {notice && (
        <div className="mb-4 flex items-start justify-between gap-3 text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-3">
          <span>{notice}</span>
          <button onClick={() => setNotice('')} className="text-emerald-700 font-bold">×</button>
        </div>
      )}



      {loading ? (
        <p className="text-sm text-ink-secondary">Loading your bookings...</p>
      ) : bookings.length === 0 ? (
        <div className="bg-white border border-cyan-pale rounded-xl p-8 text-center shadow-soft">
          <p className="text-ink-secondary text-sm mb-3">You haven't booked a trip yet.</p>
          <a href="/" className="text-sky-primary text-sm font-medium hover:underline">Browse packages →</a>
        </div>
      ) : (
        <div className="space-y-4">

          {bookings.map((booking) => {
            const pkg = booking.packages;
            const installments = installmentsByBooking[booking.id] || [];
            const paidCount = installments.filter((i) => i.status === 'verified').length;
            const travelers = Array.isArray(booking.travelers) ? booking.travelers : [];

            return (
              <div key={booking.id} className="bg-white border border-cyan-pale rounded-xl p-5 shadow-soft">

                <div className="flex flex-wrap items-start justify-between gap-3 mb-3">

                  <div>
                    <div className="flex items-center gap-1.5 text-sky-primary text-xs font-semibold uppercase tracking-wider">
                      <MapPin className="w-3.5 h-3.5" />
                      {pkg?.destination}
                    </div>
                    <h3 className="text-navy-main font-bold">{pkg?.title || 'Package'}</h3>
                  </div>

                  <span
                    className={`text-xs font-semibold px-2.5 py-1 rounded-full capitalize ${
                      BOOKING_STATUS_STYLES[booking.booking_status] || 'bg-cloud-200 text-ink-secondary'
                    }`}
                  >
                    {booking.booking_status}
                  </span>

                </div>



                <div className="flex flex-wrap gap-4 text-xs text-ink-secondary mb-4">

                  <span className="flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" /> {formatDate(booking.travel_date)}
                  </span>

                  <span className="flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" /> {booking.pax_count} traveler{booking.pax_count === 1 ? '' : 's'}
                  </span>

                  <span className="flex items-center gap-1">
                    <Wallet className="w-3.5 h-3.5" /> {formatPeso(booking.total_amount)} total
                  </span>

                  {Number(booking.discount_amount) > 0 && (
                    <span className="text-emerald-700 font-semibold">
                      Promo saved {formatPeso(booking.discount_amount)}
                    </span>
                  )}

                </div>



                {(travelers.some((t) => t.full_name) || booking.special_requests) && (
                  <details className="mb-4 text-xs text-ink-secondary">
                    <summary className="cursor-pointer text-sky-primary font-semibold">Traveler details &amp; requests</summary>

                    <div className="mt-2 space-y-1 pl-1">
                      {travelers.map((t, i) => (
                        <p key={i}>
                          {i + 1}. {t.full_name || '—'}
                          {t.passport_number ? ` · Passport ${t.passport_number}` : ''}
                        </p>
                      ))}

                      {booking.special_requests && (
                        <p className="mt-2"><span className="font-semibold">Special requests:</span> {booking.special_requests}</p>
                      )}
                    </div>
                  </details>
                )}



                {installments.length > 0 && (
                  <div className="pt-3 border-t border-cyan-pale">

                    <p className="text-xs text-ink-secondary mb-2">
                      Payment progress: {paidCount} of {installments.length} installments verified
                    </p>

                    <div className="flex gap-2 flex-wrap">
                      {installments.map((inst) => (
                        <span
                          key={inst.id}
                          className={`text-xs px-2 py-1 rounded-full ${
                            INSTALLMENT_STYLES[inst.status] || 'bg-cloud-200 text-ink-secondary'
                          }`}
                        >
                          #{inst.installment_number}: {formatPeso(inst.amount_due)} ({inst.status})
                        </span>
                      ))}
                    </div>

                  </div>
                )}



                {canChange(booking) && (
                  <div className="pt-4 mt-4 border-t border-cyan-pale flex flex-wrap gap-2 justify-end">

                    <button
                      onClick={() => setEditTarget(booking)}
                      className="px-4 py-2 rounded-lg border border-sky-primary text-sky-primary hover:bg-cloud-100 text-xs font-semibold transition-colors"
                    >
                      Edit details
                    </button>

                    {canCancel(booking) && (
                      <button
                        onClick={() => { setCancelError(''); setCancelTarget(booking); }}
                        className="px-4 py-2 rounded-lg border border-rose-300 text-rose-600 hover:bg-rose-50 text-xs font-semibold transition-colors"
                      >
                        Cancel booking
                      </button>
                    )}

                  </div>
                )}

              </div>
            );
          })}

        </div>
      )}



      {/* Cancel confirmation */}
      {cancelTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-navy-main/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-softLg">

            <h3 className="text-lg font-bold text-navy-main mb-2">Cancel this booking?</h3>

            <p className="text-sm text-ink-secondary mb-1">
              {cancelTarget.packages?.title} · {formatDate(cancelTarget.travel_date)}
            </p>

            <p className="text-xs text-ink-muted mb-4">
              Your slots will be released and unpaid installments cancelled. This cannot be undone.
            </p>

            {cancelError && (
              <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 mb-3">{cancelError}</p>
            )}

            <div className="flex gap-2">
              <button
                onClick={() => setCancelTarget(null)}
                className="flex-1 py-2.5 rounded-lg border border-cyan-pale text-ink-secondary font-semibold text-sm hover:border-sky-primary"
              >
                Keep booking
              </button>

              <button
                onClick={handleCancel}
                disabled={cancelling}
                className="flex-1 py-2.5 rounded-lg bg-brand-red hover:bg-brand-redDeep text-white font-bold text-sm disabled:opacity-60"
              >
                {cancelling ? 'Cancelling…' : 'Yes, cancel'}
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}