import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Calendar, MapPin, Users, MessageCircleQuestion, ChevronDown, ChevronUp, AlertCircle } from 'lucide-react';
import { supabase } from '../../services/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import bgPackages from '../../assets/branding/bg-packages.png';
import AskQuestionModal from '../../components/customer/AskQuestionModal';
import InquiryThreadModal from '../../components/customer/InquiryThreadModal';
import PackageCard from '../../components/customer/PackageCard';
import ReceiptModal from '../../components/common/ReceiptModal';
import InvoiceModal from '../../components/common/InvoiceModal';
import Button from '../../components/common/Button';
import { formatPeso, formatDate, localToday, getImages } from '../../utils/packageHelpers';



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
  pending: 'bg-cloud-200 text-ink-secondary',
  cancelled: 'bg-cloud-200 text-ink-muted line-through',
};

const NEEDS_PAYMENT = ['pending', 'rejected', 'overdue'];

const TABS = [
  { key: 'bookings', label: 'My bookings' },
  { key: 'inquiries', label: 'Inquiries' },
  { key: 'wishlist', label: 'Wishlist' },
];

const BOOKING_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'payment', label: 'Needs payment' },
  { key: 'completed', label: 'Completed' },
  { key: 'cancelled', label: 'Cancelled' },
];



function StatCard({ label, value, hint }) {
  return (
    <div className="bg-white border border-cloud-200 rounded-xl p-4 shadow-soft">
      <p className="text-xs text-ink-muted mb-1">{label}</p>
      <p className="text-2xl font-bold text-navy-main">{value}</p>
      {hint && <p className="text-[11px] text-ink-muted mt-0.5">{hint}</p>}
    </div>
  );
}



export default function CustomerDashboard() {
  const { profile, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [tab, setTab] = useState('bookings');
  const [filter, setFilter] = useState('all');

  const [bookings, setBookings] = useState([]);
  const [installmentsByBooking, setInstallmentsByBooking] = useState({});
  const [paymentsByInstallment, setPaymentsByInstallment] = useState({});
  const [inquiries, setInquiries] = useState([]);
  const [repliesByInquiry, setRepliesByInquiry] = useState({});
  const [wishlist, setWishlist] = useState([]);
  const [loading, setLoading] = useState(true);

  const [expanded, setExpanded] = useState({});
  const [showAskModal, setShowAskModal] = useState(false);
  const [activeInquiry, setActiveInquiry] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState('');
  const [receiptPaymentId, setReceiptPaymentId] = useState(null);
  const [invoiceBookingId, setInvoiceBookingId] = useState(null);
  const [notice, setNotice] = useState(location.state?.notice || '');
  // Id ng inquiry na dapat buksan pagdating mula sa bell (null = wala)
  const [openInquiryId, setOpenInquiryId] = useState(null);



  useEffect(() => {
    fetchBookings();
    fetchInquiries();
    fetchWishlist();
  }, []);



  // Kapag galing ka sa notification bell, ipinapasa nito ang "state" (tab, inquiryId, bookingId).
  // Dito natin binabasa iyon at binubuksan ang tamang tab, booking o thread.
  // Tumatakbo ito tuwing may bagong pag-navigate (location.key), kahit nasa Dashboard ka na.
  useEffect(() => {
    const info = location.state;

    // Kung walang ipinasa (normal na pagbukas ng Dashboard), wala tayong gagawin
    if (!info) return;

    // Buksan ang tab na hiniling (bookings o inquiries)
    if (info.tab) {
      setTab(info.tab);
    }

    // Tandaan kung aling inquiry ang bubuksan. Hindi pa natin mabubuksan agad
    // dahil baka hindi pa tapos ma-load ang listahan ng inquiries.
    if (info.inquiryId) {
      setOpenInquiryId(info.inquiryId);
    }

    // Palawakin ang booking card na iyon para makita agad ang detalye
    if (info.bookingId) {
      setExpanded((prev) => ({ ...prev, [info.bookingId]: true }));
    }
  }, [location.key]);



  // Kapag tapos nang ma-load ang inquiries, hanapin ang tinukoy at buksan ang thread nito.
  // Pagkabukas, ibabalik sa null para hindi na ito mabuksan ulit.
  useEffect(() => {
    // Kung walang hinihintay na buksan, wala tayong gagawin
    if (!openInquiryId) return;

    // Hanapin sa listahan ang inquiry na may ganitong id
    const found = inquiries.find((inq) => inq.id === openInquiryId);

    if (found) {
      setActiveInquiry(found);
      setOpenInquiryId(null);
    }
  }, [inquiries, openInquiryId]);



  const fetchInquiries = async () => {
    // Most recent activity first
    const { data } = await supabase.from('inquiries').select('*').order('last_activity_at', { ascending: false });
    const list = data || [];
    setInquiries(list);

    if (list.length === 0) return;

    // Get the messages of these inquiries, so we can show the latest reply in the list
    const ids = list.map((inq) => inq.id);

    const { data: msgs } = await supabase
      .from('inquiry_messages')
      .select('inquiry_id, message, sender_id, created_at')
      .in('inquiry_id', ids)
      .order('created_at', { ascending: true });

    // For every inquiry, keep the number of messages and the latest one
    const info = {};

    (msgs || []).forEach((msg) => {
      if (!info[msg.inquiry_id]) {
        info[msg.inquiry_id] = { count: 0, last: null };
      }

      info[msg.inquiry_id].count = info[msg.inquiry_id].count + 1;
      info[msg.inquiry_id].last = msg;
    });

    setRepliesByInquiry(info);
  };



  const fetchWishlist = async () => {
    const { data } = await supabase
      .from('customer_favorites')
      .select('package_id, packages(*)');

    setWishlist((data || []).map((row) => row.packages).filter(Boolean));
  };



  const removeFromWishlist = async (packageId) => {
    setWishlist((prev) => prev.filter((p) => p.id !== packageId));

    const { error } = await supabase
      .from('customer_favorites')
      .delete()
      .eq('customer_id', user.id)
      .eq('package_id', packageId);

    if (error) fetchWishlist();
  };



  const fetchBookings = async () => {
    setLoading(true);

    // Flag installments that passed their due date (safe to call repeatedly)
    await supabase.rpc('mark_overdue_installments');

    const { data: bookingRows } = await supabase
      .from('bookings')
      .select('*, packages(title, destination, category, duration_days, images)')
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

      const { data: paymentRows } = await supabase
        .from('payments')
        .select('id, installment_id, status, receipt_number, rejection_reason, created_at')
        .in('booking_id', bookingIds)
        .order('created_at', { ascending: false });

      // keep the newest payment per installment, but prefer the paid one
      const byInst = {};

      (paymentRows || []).forEach((pay) => {
        const current = byInst[pay.installment_id];
        if (!current || (pay.status === 'paid' && current.status !== 'paid')) byInst[pay.installment_id] = pay;
      });

      setPaymentsByInstallment(byInst);
    }

    setLoading(false);
  };



  const today = localToday();

  const canChange = (booking) => ['pending', 'confirmed'].includes(booking.booking_status);
  const canCancel = (booking) => canChange(booking) && booking.travel_date > today;

  const unpaidOf = (booking) =>
    booking.booking_status === 'cancelled'
      ? []
      : (installmentsByBooking[booking.id] || []).filter((i) => NEEDS_PAYMENT.includes(i.status));



  // Magkano na ang bayad (verified) ng bookings na kakanselahin
  const cancelPaidAmount = cancelTarget
    ? (installmentsByBooking[cancelTarget.id] || [])
        .filter((i) => i.status === 'verified')
        .reduce((sum, i) => sum + Number(i.amount_due || 0), 0)
    : 0;



  const handleCancel = async () => {
    if (!cancelTarget) return;

    setCancelling(true);
    setCancelError('');

    const { data, error } = await supabase.rpc('cancel_booking', { p_booking_id: cancelTarget.id });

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



  // ---------- Numbers for the top cards ----------

  const stats = useMemo(() => {
    const upcoming = bookings.filter((b) => b.travel_date >= today && b.booking_status !== 'cancelled').length;

    const due = bookings.flatMap((b) => unpaidOf(b));
    const dueAmount = due.reduce((sum, i) => sum + Number(i.amount_due || 0), 0);
    const attention = due.filter((i) => i.status === 'rejected' || i.status === 'overdue').length;

    return { upcoming, dueCount: due.length, dueAmount, attention };
  }, [bookings, installmentsByBooking, today]);



  const visibleBookings = bookings.filter((b) => {
    if (filter === 'upcoming') return b.travel_date >= today && ['pending', 'confirmed'].includes(b.booking_status);
    if (filter === 'payment') return unpaidOf(b).length > 0;
    if (filter === 'completed') return b.booking_status === 'completed';
    if (filter === 'cancelled') return b.booking_status === 'cancelled';
    return true;
  });



  return (
    <div className="dashboard-page max-w-6xl mx-auto py-4">

      {/* ---------- Welcome banner ---------- */}
      <div
        className="relative rounded-2xl overflow-hidden mb-6 bg-cover bg-center"
        style={{ backgroundImage: `url(${bgPackages})` }}
      >
        <div className="absolute inset-0 dashboard-overlay" />

        <div className="relative z-10 px-6 sm:px-8 py-8 flex items-center justify-between flex-wrap gap-4">

          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-white">Hi, {profile?.full_name || 'Traveler'}</h1>
            <p className="text-white/90 text-sm mt-1">Manage your trips, payments and questions here.</p>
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

      {/* ---------- Top cards ---------- */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <StatCard label="Total bookings" value={bookings.length} />
        <StatCard label="Upcoming trips" value={stats.upcoming} />
        <StatCard
          label="Payments due"
          value={stats.dueCount}
          hint={stats.dueCount > 0 ? formatPeso(stats.dueAmount) : 'All caught up'}
        />
        <StatCard label="Saved trips" value={wishlist.length} />
      </div>



      {stats.attention > 0 && (
        <div className="mb-6 flex items-start gap-3 text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
          <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">{stats.attention} payment{stats.attention === 1 ? '' : 's'} need your attention</p>
            <p className="text-xs">Some installments are overdue or were rejected. Open the filter "Needs payment" to fix them.</p>
          </div>
        </div>
      )}

      {notice && (
        <div className="mb-6 flex items-start justify-between gap-3 text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-3">
          <span>{notice}</span>
          <button onClick={() => setNotice('')} className="text-emerald-700 font-bold">×</button>
        </div>
      )}



      {/* ---------- Tabs ---------- */}
      <div className="flex gap-1 border-b border-cloud-200 mb-6 overflow-x-auto">
        {TABS.map((t) => {
          const count = t.key === 'inquiries' ? inquiries.length : t.key === 'wishlist' ? wishlist.length : bookings.length;

          return (
            <button
              key={t.key}
              aria-pressed={tab === t.key} onClick={() => setTab(t.key)}
              className={`whitespace-nowrap px-4 py-3 text-sm font-semibold border-b-2 -mb-px transition-colors ${
                tab === t.key ? 'border-sky-primary text-sky-primary' : 'border-transparent text-ink-secondary hover:text-ink-primary'
              }`}
            >
              {t.label} <span className="text-xs text-ink-muted ml-1">{count}</span>
            </button>
          );
        })}
      </div>



      {/* ---------- BOOKINGS ---------- */}
      {tab === 'bookings' && (
        <>
          <div className="flex flex-wrap gap-2 mb-5">
            {BOOKING_FILTERS.map((f) => (
              <button
                key={f.key}
                aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                  filter === f.key
                    ? 'bg-sky-primary border-sky-primary text-white'
                    : 'bg-white border-cloud-200 text-ink-secondary hover:border-sky-primary'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>



          {loading ? (
            <p className="text-sm text-ink-secondary">Loading your bookings…</p>
          ) : visibleBookings.length === 0 ? (
            <div className="bg-white border border-cloud-200 rounded-xl p-8 text-center shadow-soft">
              <p className="text-ink-secondary text-sm mb-3">
                {bookings.length === 0 ? "You haven't booked a trip yet." : 'No bookings match this filter.'}
              </p>
              <Link to="/" className="text-sky-primary text-sm font-medium hover:underline">Browse packages →</Link>
            </div>
          ) : (
            <div className="space-y-4">

              {visibleBookings.map((booking) => {
                const pkg = booking.packages;
                const installments = installmentsByBooking[booking.id] || [];
                const paidCount = installments.filter((i) => i.status === 'verified').length;
                const activeCount = installments.filter((i) => i.status !== 'cancelled').length;
                const unpaid = unpaidOf(booking);
                const nextToPay = unpaid[0];
                const travelers = Array.isArray(booking.travelers) ? booking.travelers : [];
                const cover = pkg ? getImages(pkg)[0] : null;
                const isOpen = Boolean(expanded[booking.id]);

                return (
                  <div key={booking.id} className="bg-white border border-cloud-200 rounded-2xl shadow-soft overflow-hidden">

                    <div className="flex flex-col sm:flex-row">

                      <div className="sm:w-48 h-36 sm:h-auto shrink-0 bg-cloud-100 relative">
                        {cover ? (
                          <img src={cover} alt={pkg?.title} className="absolute inset-0 w-full h-full object-cover" />
                        ) : (
                          <div className="absolute inset-0 bg-gradient-to-br from-sky-primary/25 via-cloud-100 to-cyan-pale flex items-center justify-center text-ink-muted">
                            <MapPin className="w-6 h-6" />
                          </div>
                        )}
                      </div>

                      <div className="flex-1 p-5 min-w-0">

                        <div className="flex flex-wrap items-start justify-between gap-2 mb-2">
                          <div className="min-w-0">
                            <p className="flex items-center gap-1 text-sky-primary text-xs font-semibold uppercase tracking-wider">
                              <MapPin className="w-3.5 h-3.5" />
                              <span className="truncate">{pkg?.destination}</span>
                            </p>
                            <h3 className="text-navy-main font-bold">{pkg?.title || 'Package'}</h3>
                          </div>

                          <span className={`text-xs font-semibold px-2.5 py-1 rounded-full capitalize ${BOOKING_STATUS_STYLES[booking.booking_status] || 'bg-cloud-200 text-ink-secondary'}`}>
                            {booking.booking_status}
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-secondary mb-3">
                          <span className="flex items-center gap-1"><Calendar className="w-3.5 h-3.5" /> {formatDate(booking.travel_date)}</span>
                          <span className="flex items-center gap-1"><Users className="w-3.5 h-3.5" /> {booking.pax_count} traveler{booking.pax_count === 1 ? '' : 's'}</span>
                          <span className="font-semibold text-ink-primary">{formatPeso(booking.total_amount)}</span>
                          {Number(booking.discount_amount) > 0 && (
                            <span className="text-emerald-700 font-semibold">Promo saved {formatPeso(booking.discount_amount)}</span>
                          )}
                        </div>

                        {activeCount > 0 && (
                          <div className="mb-3">
                            <div className="flex justify-between text-[11px] text-ink-muted mb-1">
                              <span>Payment progress</span>
                              <span>{paidCount} of {activeCount} paid</span>
                            </div>
                            <div className="h-1.5 bg-cloud-200 rounded-full overflow-hidden">
                              <div className="h-full bg-sky-primary" style={{ width: `${(paidCount / activeCount) * 100}%` }} />
                            </div>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2">

                          {nextToPay && (
                            <Link
                              to={`/pay/${nextToPay.id}`}
                              className="px-4 py-2 rounded-lg bg-sky-primary hover:bg-sky-deep text-white text-xs font-bold transition-colors"
                            >
                              Pay {formatPeso(nextToPay.amount_due)} · due {formatDate(nextToPay.due_date)}
                            </Link>
                          )}

                          <Button size="sm" variant="secondary" onClick={() => setInvoiceBookingId(booking.id)}>View invoice</Button>

                          {canChange(booking) && (
                            <Button size="sm" variant="secondary" onClick={() => navigate(`/bookings/${booking.id}/edit`)}>Edit details</Button>
                          )}

                          {canCancel(booking) && (
                            <Button size="sm" variant="dangerOutline" onClick={() => { setCancelError(''); setCancelTarget(booking); }}>
                              Cancel booking
                            </Button>
                          )}

                          <button
                            onClick={() => setExpanded((prev) => ({ ...prev, [booking.id]: !prev[booking.id] }))}
                            className="ml-auto flex items-center gap-1 text-xs font-semibold text-sky-primary hover:underline"
                          >
                            {isOpen ? 'Hide details' : 'Payments & details'}
                            {isOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          </button>

                        </div>

                      </div>
                    </div>



                    {isOpen && (
                      <div className="border-t border-cloud-200 bg-cloud-50/60 p-5 space-y-4">

                        {installments.length > 0 && (
                          <div className="space-y-2">
                            {installments.map((inst) => {
                              const pay = paymentsByInstallment[inst.id];
                              const needsPayment = NEEDS_PAYMENT.includes(inst.status) && booking.booking_status !== 'cancelled';

                              return (
                                <div key={inst.id} className="flex flex-wrap items-center justify-between gap-3 bg-white border border-cloud-200 rounded-lg px-3 py-2">

                                  <div className="text-xs">
                                    <p className="font-semibold text-ink-primary">Installment {inst.installment_number}: {formatPeso(inst.amount_due)}</p>
                                    <p className="text-ink-muted">Due {formatDate(inst.due_date)}</p>
                                    {inst.status === 'rejected' && pay?.rejection_reason && (
                                      <p className="text-rose-600 mt-0.5">Rejected: {pay.rejection_reason}</p>
                                    )}
                                  </div>

                                  <div className="flex items-center gap-2">
                                    <span className={`text-xs px-2 py-1 rounded-full capitalize ${INSTALLMENT_STYLES[inst.status] || 'bg-cloud-200 text-ink-secondary'}`}>
                                      {inst.status === 'verified' ? 'paid' : inst.status === 'submitted' ? 'waiting for review' : inst.status}
                                    </span>

                                    {needsPayment && (
                                      <Link
                                        to={`/pay/${inst.id}`}
                                        className="px-3 py-1.5 rounded-lg bg-sky-primary hover:bg-sky-deep text-white text-xs font-bold transition-colors"
                                      >
                                        {inst.status === 'rejected' ? 'Pay again' : 'Pay now'}
                                      </Link>
                                    )}

                                    {inst.status === 'verified' && pay?.status === 'paid' && (
                                      <Button size="sm" variant="secondary" onClick={() => setReceiptPaymentId(pay.id)}>View receipt</Button>
                                    )}
                                  </div>

                                </div>
                              );
                            })}
                          </div>
                        )}

                        {(travelers.some((t) => t.full_name) || booking.special_requests) && (
                          <div className="text-xs text-ink-secondary space-y-1">
                            <p className="font-semibold text-ink-primary">Travelers</p>

                            {travelers.map((t, i) => (
                              <p key={i}>
                                {i + 1}. {t.full_name || '—'}
                                {t.passport_number ? ` · Passport ${t.passport_number}` : ''}
                              </p>
                            ))}

                            {booking.special_requests && (
                              <p className="pt-1"><span className="font-semibold">Special requests:</span> {booking.special_requests}</p>
                            )}
                          </div>
                        )}

                      </div>
                    )}

                  </div>
                );
              })}

            </div>
          )}
        </>
      )}



      {/* ---------- INQUIRIES ---------- */}
      {tab === 'inquiries' && (
        <>
          {inquiries.length === 0 ? (
            <div className="bg-white border border-cloud-200 rounded-xl p-8 text-center shadow-soft">
              <p className="text-ink-secondary text-sm mb-4">You haven't asked us anything yet.</p>
              <Button onClick={() => setShowAskModal(true)}>Ask a question</Button>
            </div>
          ) : (
            <div className="space-y-3">
              {inquiries.map((inq) => {
                const info = repliesByInquiry[inq.id];
                const last = info ? info.last : null;

                // True when the latest message was written by SkySurfers staff
                const teamReplied = last && last.sender_id !== user.id;

                // Badge colors for the status
                let statusStyle = 'bg-amber-100 text-amber-700';
                if (inq.status === 'resolved') statusStyle = 'bg-emerald-100 text-emerald-700';
                if (inq.status === 'in_progress') statusStyle = 'bg-sky-100 text-sky-700';

                return (
                  <button
                    key={inq.id}
                    onClick={() => setActiveInquiry(inq)}
                    className="w-full text-left bg-white border border-cloud-200 rounded-xl p-4 shadow-soft hover:border-sky-primary transition-colors"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-ink-primary line-clamp-1">{inq.subject || inq.message}</p>
                        {inq.subject && <p className="text-xs text-ink-secondary line-clamp-1 mt-0.5">{inq.message}</p>}
                      </div>

                      <span className={'text-xs font-semibold px-2.5 py-1 rounded-full capitalize shrink-0 ' + statusStyle}>
                        {inq.status.replace('_', ' ')}
                      </span>
                    </div>

                    {/* Latest message of the conversation */}
                    {last && (
                      <div className={'mt-3 rounded-lg px-3 py-2 text-xs ' + (teamReplied ? 'bg-cyan-pale/40 border border-sky-primary/30' : 'bg-cloud-50 border border-cloud-200')}>
                        <p className={'font-semibold mb-0.5 ' + (teamReplied ? 'text-sky-deep' : 'text-ink-muted')}>
                          {teamReplied ? 'SkySurfers Team replied' : 'You replied'}
                        </p>
                        <p className="text-ink-secondary line-clamp-2">{last.message}</p>
                      </div>
                    )}

                    <p className="text-[11px] text-ink-muted mt-2">
                      Asked on {formatDate(String(inq.created_at).slice(0, 10))}
                      {info ? ' • ' + info.count + (info.count === 1 ? ' message' : ' messages') : ' • No replies yet'}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}



      {/* ---------- WISHLIST ---------- */}
      {tab === 'wishlist' && (
        <>
          {wishlist.length === 0 ? (
            <div className="bg-white border border-cloud-200 rounded-xl p-8 text-center shadow-soft">
              <p className="text-ink-secondary text-sm mb-3">No saved trips yet. Tap the heart on a package to save it.</p>
              <Link to="/" className="text-sky-primary text-sm font-medium hover:underline">Browse packages →</Link>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-5">
              {wishlist.map((pkg) => (
                <PackageCard
                  key={pkg.id}
                  pkg={pkg}
                  isFavorite
                  onSelect={(p) => navigate(`/packages/${p.id}`)}
                  onToggleFavorite={removeFromWishlist}
                />
              ))}
            </div>
          )}
        </>
      )}



      <ReceiptModal paymentId={receiptPaymentId} onClose={() => setReceiptPaymentId(null)} />
      <InvoiceModal bookingId={invoiceBookingId} onClose={() => setInvoiceBookingId(null)} />



      {/* Cancel confirmation */}
      {cancelTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-navy-main/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-softLg">

            <h3 className="text-lg font-bold text-navy-main mb-2">Cancel this booking?</h3>

            <p className="text-sm text-ink-secondary mb-1">
              {cancelTarget.packages?.title} · {formatDate(cancelTarget.travel_date)}
            </p>

            {/* UC-4.6: ipakita muna ang cancellation terms bago mag-confirm */}
            <div className="text-xs text-ink-secondary bg-cloud-100 rounded-lg px-3 py-2 mb-3 space-y-1">
              <p className="font-semibold text-ink-primary">Cancellation terms</p>
              <p>- Your reserved slots will be released.</p>
              <p>- Unpaid installments will be cancelled.</p>
              <p>- Payments already approved are not removed automatically. Our team will contact you about any refund.</p>
              <p>- Bookings cannot be cancelled on or after the travel date.</p>
            </div>

            {cancelPaidAmount > 0 ? (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-3">
                You have already paid {formatPeso(cancelPaidAmount)} for this booking. It is handled under the terms above.
              </p>
            ) : (
              <p className="text-xs text-ink-muted mb-3">You have not paid anything for this booking yet.</p>
            )}

            <p className="text-xs text-ink-muted mb-4">This cannot be undone.</p>

            {cancelError && (
              <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 mb-3">{cancelError}</p>
            )}

            <div className="flex gap-2">
              <Button variant="neutral" className="flex-1" onClick={() => setCancelTarget(null)}>Keep booking</Button>
              <Button variant="danger" className="flex-1" onClick={handleCancel} loading={cancelling}>Yes, cancel</Button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
