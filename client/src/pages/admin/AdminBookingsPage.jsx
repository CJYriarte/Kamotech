import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronUp, Search, Calendar, Users } from 'lucide-react';
import { supabase } from '../../services/supabaseClient';
import Button from '../../components/common/Button';
import ReceiptModal from '../../components/common/ReceiptModal';
import InvoiceModal from '../../components/common/InvoiceModal';
import { formatPeso, formatDate } from '../../utils/packageHelpers';
import { METHOD_LABELS } from '../../utils/paymentAccounts';
import { TOUR_GUIDES_ENABLED } from '../../utils/features';



/*
  Hide most of a passport or ID number on the screen.
  Example: P1234821 becomes P•••••21 (only the first and last 2 are shown).
  Staff do not need the full number to track a booking.
*/
function maskNumber(value) {
  const text = String(value || '');

  if (text.length <= 4) return '••••';

  return text.slice(0, 1) + '•'.repeat(text.length - 3) + text.slice(-2);
}



const STATUS_STYLES = {
  pending: 'bg-amber-100 text-amber-700',
  confirmed: 'bg-emerald-100 text-emerald-700',
  cancelled: 'bg-rose-100 text-rose-700',
  completed: 'bg-sky-100 text-sky-700',
  partial: 'bg-sky-100 text-sky-700',
  fully_paid: 'bg-emerald-100 text-emerald-700',
  verified: 'bg-emerald-100 text-emerald-700',
  submitted: 'bg-sky-100 text-sky-700',
  rejected: 'bg-rose-100 text-rose-700',
  overdue: 'bg-amber-100 text-amber-700',
};

const PAYMENT_LABELS = {
  pending: 'Unpaid',
  partial: 'Partly paid',
  fully_paid: 'Fully paid',
};

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'review', label: 'Needs review' },
  { key: 'pending', label: 'Pending' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'completed', label: 'Completed' },
  { key: 'cancelled', label: 'Cancelled' },
];

const inputClass =
  'w-full px-3 py-2.5 rounded-lg border border-cloud-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-sky-primary';

const selectClass =
  'w-full text-xs border border-cloud-200 rounded-lg px-2 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-sky-primary';



function Chip({ value, label }) {
  return (
    <span className={`inline-block text-xs font-semibold px-2.5 py-1 rounded-full capitalize ${STATUS_STYLES[value] || 'bg-cloud-200 text-ink-secondary'}`}>
      {label || String(value || '').replace('_', ' ')}
    </span>
  );
}



function Labeled({ label, children }) {
  return (
    <div>
      <p className="text-[11px] uppercase tracking-wider text-ink-muted font-semibold mb-1">{label}</p>
      {children}
    </div>
  );
}



export default function AdminBookingsPage() {
  const [bookings, setBookings] = useState([]);
  const [guides, setGuides] = useState([]);
  const [summary, setSummary] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // CHANGED (UC-5.1): true when the list could not be loaded, so we can show Retry
  const [loadFailed, setLoadFailed] = useState(false);

  const [notice, setNotice] = useState('');

  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');

  // UC-5.1: dagdag na filter ayon sa package, payment status at petsa ng biyahe
  const [packageFilter, setPackageFilter] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [expandedId, setExpandedId] = useState(null);
  // CHANGED (UC-5.1): detail also keeps the inquiries linked to the booking
  const [detail, setDetail] = useState({ installments: [], payments: [], inquiries: [] });

  const [receiptId, setReceiptId] = useState(null);
  const [invoiceBookingId, setInvoiceBookingId] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [recordTarget, setRecordTarget] = useState(null);
  const [recordMethod, setRecordMethod] = useState('cash');
  const [recordRef, setRecordRef] = useState('');
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState('');



  useEffect(() => { init(); }, []);

  const init = async () => {
    // CHANGED (UC-5.1): clear the old error first, so Retry does not leave a stale message
    setError('');

    await supabase.rpc('mark_overdue_installments');
    await Promise.all([loadBookings(), loadGuides()]);
  };



  const loadBookings = async () => {
    setLoading(true);
    setLoadFailed(false);

    const { data, error: loadError } = await supabase
      .from('bookings')
      .select(`
        *,
        packages(title, destination),
        customer:profiles!bookings_customer_id_fkey(full_name, contact_number),
        guide:profiles!bookings_assigned_guide_id_fkey(id, full_name)
      `)
      .order('created_at', { ascending: false });

    // CHANGED (UC-5.1): remember the failure so the page can show a Retry button
    // The real message stays out of the screen (Security Doc #6: safe error messages)
    if (loadError) {
      setError('The bookings could not be loaded. Please try again.');
      setLoadFailed(true);
    }

    const rows = data || [];
    setBookings(rows);

    // One extra query gives every row its "2 of 3 paid" and "needs review" info
    if (rows.length > 0) {
      const { data: insts } = await supabase
        .from('payment_installments')
        .select('booking_id, status, amount_due')
        .in('booking_id', rows.map((r) => r.id));

      const map = {};

      (insts || []).forEach((i) => {
        const s = map[i.booking_id] || { total: 0, paid: 0, paidAmount: 0, submitted: 0, overdue: 0, unpaid: 0 };

        if (i.status !== 'cancelled') s.total += 1;

        if (i.status === 'verified') {
          s.paid += 1;
          s.paidAmount += Number(i.amount_due || 0);
        }

        if (i.status === 'submitted') s.submitted += 1;
        if (i.status === 'overdue') s.overdue += 1;

        // CHANGED (UC-5.1): count installments that still need money (for the Follow Up button)
        if (i.status === 'pending' || i.status === 'overdue' || i.status === 'rejected') s.unpaid += 1;

        map[i.booking_id] = s;
      });

      setSummary(map);
    }

    setLoading(false);
  };



  const loadGuides = async () => {
    // Tour guides are hidden for now (see utils/features.js), so there is nothing to load
    if (!TOUR_GUIDES_ENABLED) return;

    // The old tour_guide role no longer exists. Any CSR can be assigned when this is turned on.
    const { data } = await supabase.from('profiles').select('id, full_name').eq('role', 'csr');
    setGuides(data || []);
  };



  const loadDetail = async (bookingId) => {
    const [{ data: installments }, { data: payments }, { data: linkedInquiries }] = await Promise.all([
      supabase.from('payment_installments').select('*').eq('booking_id', bookingId).order('installment_number'),
      supabase.from('payments').select('*').eq('booking_id', bookingId).order('created_at', { ascending: false }),
      // CHANGED (UC-5.1): inquiries that are linked to this booking
      supabase.from('inquiries').select('id, subject, status, created_at').eq('booking_id', bookingId).order('created_at', { ascending: false }),
    ]);

    setDetail({ installments: installments || [], payments: payments || [], inquiries: linkedInquiries || [] });
  };



  const toggleExpand = async (bookingId) => {
    if (expandedId === bookingId) {
      setExpandedId(null);
      return;
    }

    setExpandedId(bookingId);
    setDetail({ installments: [], payments: [], inquiries: [] });
    await loadDetail(bookingId);
  };



  const refresh = async (bookingId) => {
    await Promise.all([loadBookings(), loadDetail(bookingId)]);
  };



  const updateBooking = async (id, patch) => {
    setError('');
    const { error: updateError } = await supabase.from('bookings').update(patch).eq('id', id);
    if (updateError) setError(updateError.message);
    else loadBookings();
  };



  const latestPayment = (instId) => detail.payments.find((p) => p.installment_id === instId && p.status === 'pending');
  const paidPayment = (instId) => detail.payments.find((p) => p.installment_id === instId && p.status === 'paid');
  const rejectedPayment = (instId) => detail.payments.find((p) => p.installment_id === instId && p.status === 'rejected');



  // The proof file is private, so we ask for a short-lived link.
  const viewProof = async (path) => {
    if (!path) return;

    if (/^https?:\/\//i.test(path)) {
      window.open(path, '_blank', 'noopener');
      return;
    }

    const win = window.open('', '_blank');
    const { data, error: signError } = await supabase.storage.from('payment-proofs').createSignedUrl(path, 300);

    if (signError || !data?.signedUrl) {
      if (win) win.close();
      setError(signError?.message || 'Could not open the proof file.');
      return;
    }

    if (win) win.location.href = data.signedUrl;
    else window.location.href = data.signedUrl;
  };



  const approve = async (payment, bookingId) => {
    setBusy(true);
    setError('');

    const { error: rpcError } = await supabase.rpc('review_payment', {
      p_payment_id: payment.id,
      p_approve: true,
    });

    setBusy(false);

    if (rpcError) { setError(rpcError.message); return; }

    setNotice('Payment approved and the receipt was issued.');
    refresh(bookingId);
  };



  const confirmReject = async () => {
    if (!rejectReason.trim()) {
      setModalError('Please write the reason so the customer knows what to fix.');
      return;
    }

    setBusy(true);
    setModalError('');

    const { error: rpcError } = await supabase.rpc('review_payment', {
      p_payment_id: rejectTarget.payment.id,
      p_approve: false,
      p_reason: rejectReason.trim(),
    });

    setBusy(false);

    if (rpcError) { setModalError(rpcError.message); return; }

    const bookingId = rejectTarget.bookingId;
    setRejectTarget(null);
    setRejectReason('');
    setNotice('Payment rejected. The customer was notified.');
    refresh(bookingId);
  };



  const confirmRecord = async () => {
    setBusy(true);
    setModalError('');

    const { error: rpcError } = await supabase.rpc('staff_record_payment', {
      p_installment_id: recordTarget.installment.id,
      p_method: recordMethod,
      p_reference_number: recordRef.trim() || null,
    });

    setBusy(false);

    if (rpcError) { setModalError(rpcError.message); return; }

    const bookingId = recordTarget.bookingId;
    setRecordTarget(null);
    setRecordRef('');
    setNotice('Payment recorded and the receipt was issued.');
    refresh(bookingId);
  };



  // ---------- Filters ----------

  const counts = useMemo(() => {
    const c = { all: 0, review: 0, pending: 0, confirmed: 0, completed: 0, cancelled: 0 };

    bookings.forEach((b) => {
      if (c[b.booking_status] !== undefined) c[b.booking_status] += 1;

      /* CHANGED (stepU): a cancelled booking is not counted in "All" or "Needs review" (it is only in the Cancelled tab) */
      if (b.booking_status !== 'cancelled') {
        c.all += 1;
        if (summary[b.id]?.submitted > 0) c.review += 1;
      }
    });

    return c;
  }, [bookings, summary]);



  // Listahan ng package titles para sa dropdown (walang doble)
  const packageOptions = useMemo(() => {
    const titles = [];

    bookings.forEach((b) => {
      const title = b.packages?.title;
      if (title && !titles.includes(title)) titles.push(title);
    });

    return titles.sort();
  }, [bookings]);

  // Mali ang petsa kung ang "To" ay mas maaga kaysa sa "From"
  const dateRangeInvalid = dateFrom !== '' && dateTo !== '' && dateTo < dateFrom;

  const anyExtraFilter = packageFilter !== '' || paymentFilter !== '' || dateFrom !== '' || dateTo !== '' || search !== '';

  const clearFilters = () => {
    setSearch('');
    setPackageFilter('');
    setPaymentFilter('');
    setDateFrom('');
    setDateTo('');
  };



  const visible = bookings.filter((b) => {
    /* CHANGED (stepU): a cancelled booking is not shown in "All" or "Needs review". Staff can still see it in the Cancelled tab. */
    if ((filter === 'all' || filter === 'review') && b.booking_status === 'cancelled') return false;

    if (filter === 'review' && !(summary[b.id]?.submitted > 0)) return false;
    if (['pending', 'confirmed', 'completed', 'cancelled'].includes(filter) && b.booking_status !== filter) return false;

    if (packageFilter !== '' && b.packages?.title !== packageFilter) return false;
    if (paymentFilter !== '' && b.payment_status !== paymentFilter) return false;

    // Petsa ng biyahe (YYYY-MM-DD kaya pwedeng i-compare bilang text).
    // Kapag mali ang range, hindi muna ginagamit ang petsa.
    if (!dateRangeInvalid) {
      if (dateFrom !== '' && String(b.travel_date) < dateFrom) return false;
      if (dateTo !== '' && String(b.travel_date) > dateTo) return false;
    }

    const q = search.trim().toLowerCase();
    if (!q) return true;

    return [b.reference_no, b.packages?.title, b.packages?.destination, b.customer?.full_name, b.customer?.contact_number, b.id]
      .filter(Boolean)
      .some((v) => String(v).toLowerCase().includes(q));
  });



  return (
    <div className="p-6 max-w-6xl mx-auto">

      <div className="mb-5">
        <h1 className="text-2xl font-bold text-navy-main">Booking Tracking</h1>
        <p className="text-sm text-ink-secondary">Review payments, issue receipts and manage booking status.</p>
      </div>



      {notice && (
        <div className="mb-4 flex items-start justify-between gap-3 text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-3">
          <span>{notice}</span>
          <button onClick={() => setNotice('')} className="font-bold">×</button>
        </div>
      )}

      {error && (
        <div className="mb-4 flex items-start justify-between gap-3 text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-4 py-3">
          <span>{error}</span>
          <button onClick={() => setError('')} className="font-bold">×</button>
        </div>
      )}



      {/* Search + filters */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-3 mb-5">

        <div className="relative lg:w-80">
          <Search className="absolute left-3 top-3 w-4 h-4 text-ink-muted" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search bookings" placeholder="Search reference no., customer or package"
            className={`${inputClass} pl-9`}
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                filter === f.key
                  ? 'bg-sky-primary border-sky-primary text-white'
                  : 'bg-white border-cloud-200 text-ink-secondary hover:border-sky-primary'
              }`}
            >
              {f.label} <span className={filter === f.key ? 'text-white/80' : 'text-ink-muted'}>{counts[f.key]}</span>
            </button>
          ))}
        </div>

      </div>



      {/* UC-5.1: dagdag na filter (package, payment, petsa ng biyahe) */}
      <div className="flex flex-wrap items-end gap-3 mb-5">

        <div>
          <p className="text-[11px] uppercase tracking-wider text-ink-muted font-semibold mb-1">Package</p>
          <select value={packageFilter} onChange={(e) => setPackageFilter(e.target.value)} className={selectClass} aria-label="Package">
            <option value="">All packages</option>
            {packageOptions.map((title) => <option key={title} value={title}>{title}</option>)}
          </select>
        </div>

        <div>
          <p className="text-[11px] uppercase tracking-wider text-ink-muted font-semibold mb-1">Payment</p>
          <select value={paymentFilter} onChange={(e) => setPaymentFilter(e.target.value)} className={selectClass} aria-label="Payment">
            <option value="">All payments</option>
            <option value="pending">Unpaid</option>
            <option value="partial">Partly paid</option>
            <option value="fully_paid">Fully paid</option>
          </select>
        </div>

        <div>
          <p className="text-[11px] uppercase tracking-wider text-ink-muted font-semibold mb-1">Travel from</p>
          <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className={selectClass} aria-label="Travel from" />
        </div>

        <div>
          <p className="text-[11px] uppercase tracking-wider text-ink-muted font-semibold mb-1">Travel to</p>
          <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className={selectClass} aria-label="Travel to" />
        </div>

        {anyExtraFilter && (
          <Button size="sm" variant="neutral" onClick={clearFilters}>Clear filters</Button>
        )}

      </div>

      {dateRangeInvalid && (
        <p className="mb-4 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
          The "Travel to" date is earlier than "Travel from". Please fix the dates. The date filter is ignored for now.
        </p>
      )}



      {loading ? (
        <p className="text-sm text-ink-secondary">Loading bookings…</p>
      ) : loadFailed ? (
        /* CHANGED (UC-5.1): the list failed to load, so offer Retry */
        <div className="bg-white border border-cloud-200 rounded-xl p-8 text-center text-sm text-ink-secondary shadow-soft">
          <p className="mb-3">The bookings could not be loaded.</p>
          <Button size="sm" onClick={init}>Retry</Button>
        </div>
      ) : visible.length === 0 ? (
        <div className="bg-white border border-cloud-200 rounded-xl p-8 text-center text-sm text-ink-secondary shadow-soft">
          No bookings match this view.
        </div>
      ) : (
        <div className="space-y-3">

          {visible.map((b) => {
            const open = expandedId === b.id;
            const travelers = Array.isArray(b.travelers) ? b.travelers : [];
            const s = summary[b.id];

            return (
              <div key={b.id} className="bg-white border border-cyan-pale rounded-xl shadow-soft">

                <div className="p-4 grid grid-cols-1 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1.3fr)_auto] gap-4 items-start">

                  {/* Who and what */}
                  <div className="min-w-0">
                    <p className="text-[11px] text-ink-muted font-mono mb-0.5">{b.reference_no || '#' + String(b.id).slice(0, 8).toUpperCase()}</p>
                    <p className="font-bold text-ink-primary leading-snug">{b.packages?.title}</p>
                    <p className="text-sm text-ink-secondary mt-0.5">{b.customer?.full_name}</p>
                    {b.customer?.contact_number && <p className="text-xs text-ink-muted">{b.customer.contact_number}</p>}
                  </div>



                  {/* Trip + money */}
                  <div className="space-y-1.5 text-sm">
                    <p className="flex items-center gap-1.5 text-ink-secondary"><Calendar className="w-3.5 h-3.5 text-ink-muted" /> {formatDate(b.travel_date)}</p>
                    <p className="flex items-center gap-1.5 text-ink-secondary"><Users className="w-3.5 h-3.5 text-ink-muted" /> {b.pax_count} traveler{b.pax_count === 1 ? '' : 's'}</p>
                    <p className="font-bold text-ink-primary">{formatPeso(b.total_amount)}</p>
                  </div>



                  {/* Status + assignment */}
                  <div className="space-y-3">

                    <div className="flex flex-wrap items-center gap-2">
                      <Chip value={b.payment_status} label={PAYMENT_LABELS[b.payment_status]} />

                      {s?.total > 0 && <span className="text-xs text-ink-muted">{s.paid} of {s.total} paid</span>}

                      {s?.submitted > 0 && (
                        <span className="text-xs font-semibold bg-violet-100 text-violet-700 rounded-full px-2 py-0.5">
                          {s.submitted} to review
                        </span>
                      )}

                      {s?.overdue > 0 && (
                        <span className="text-xs font-semibold bg-rose-100 text-rose-700 rounded-full px-2 py-0.5">
                          {s.overdue} overdue
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <Labeled label="Booking status">
                        <select
                          value={b.booking_status}
                          onChange={(e) => updateBooking(b.id, { booking_status: e.target.value })}
                          className={`${selectClass} capitalize`}
                        >
                          {['pending', 'confirmed', 'cancelled', 'completed'].map((st) => (
                            <option key={st} value={st}>{st}</option>
                          ))}
                        </select>
                      </Labeled>

                      {TOUR_GUIDES_ENABLED && (
                        <Labeled label="Tour guide">
                          <select
                            value={b.assigned_guide_id || ''}
                            onChange={(e) => updateBooking(b.id, { assigned_guide_id: e.target.value || null })}
                            className={selectClass}
                          >
                            <option value="">Not assigned</option>
                            {guides.map((g) => <option key={g.id} value={g.id}>{g.full_name}</option>)}
                          </select>
                        </Labeled>
                      )}
                    </div>

                  </div>



                  <div className="flex flex-col gap-2">
                    <Button size="sm" variant={s?.submitted > 0 ? 'primary' : 'secondary'} onClick={() => toggleExpand(b.id)}>
                      {open ? <>Hide <ChevronUp className="w-3.5 h-3.5" /></> : <>Payments <ChevronDown className="w-3.5 h-3.5" /></>}
                    </Button>

                    <Button size="sm" variant="secondary" onClick={() => setInvoiceBookingId(b.id)}>Invoice</Button>

                    {/* CHANGED (UC-5.1): Follow Up goes to the Follow-Ups page for unpaid or overdue bookings */}
                    {s?.unpaid > 0 && b.booking_status !== 'cancelled' && (
                      <Link
                        to={'/admin/follow-ups?booking=' + encodeURIComponent(b.id)}
                        className="text-center text-xs font-semibold rounded-lg px-3 py-2 border border-sky-primary text-sky-primary hover:bg-sky-50"
                      >
                        Follow Up
                      </Link>
                    )}
                  </div>

                </div>



                {open && (
                  <div className="border-t border-cyan-pale p-4 space-y-4 bg-cloud-50/50">

                    {(travelers.some((t) => t.full_name) || b.special_requests || Number(b.discount_amount) > 0) && (
                      <div className="text-xs text-ink-secondary space-y-1">
                        {travelers.map((t, i) => (
                          <p key={i}>{i + 1}. {t.full_name || '—'}{t.passport_number ? ` · Passport ${maskNumber(t.passport_number)}` : ''}</p>
                        ))}
                        {b.special_requests && <p><span className="font-semibold">Special requests:</span> {b.special_requests}</p>}
                        {Number(b.discount_amount) > 0 && <p>Promo discount: {formatPeso(b.discount_amount)}</p>}
                      </div>
                    )}



                    {/* CHANGED (UC-5.1): inquiries linked to this booking */}
                    <div className="text-xs text-ink-secondary">
                      <p className="font-semibold text-ink-primary mb-1">Linked inquiries</p>

                      {detail.inquiries.length === 0 ? (
                        <p className="text-ink-muted">No inquiries are linked to this booking.</p>
                      ) : (
                        detail.inquiries.map((inq) => (
                          <p key={inq.id}>
                            {inq.subject || 'Inquiry'} · <span className="capitalize">{String(inq.status || '').replace('_', ' ')}</span> · {formatDate(inq.created_at)}
                          </p>
                        ))
                      )}
                    </div>



                    {detail.installments.length === 0 ? (
                      <p className="text-xs text-ink-muted">Loading installments…</p>
                    ) : (
                      detail.installments.map((inst) => {
                        const pending = latestPayment(inst.id);
                        const paid = paidPayment(inst.id);
                        const rejected = rejectedPayment(inst.id);
                        const canRecord = ['pending', 'submitted', 'rejected', 'overdue'].includes(inst.status) && b.booking_status !== 'cancelled';

                        return (
                          <div key={inst.id} className="bg-white border border-cloud-200 rounded-lg p-3 flex flex-wrap items-center justify-between gap-3">

                            <div className="text-xs">
                              <p className="font-semibold text-ink-primary">
                                Installment {inst.installment_number}: {formatPeso(inst.amount_due)}
                              </p>
                              <p className="text-ink-muted">Due {formatDate(inst.due_date)}</p>

                              {pending && (
                                <p className="text-ink-secondary mt-1">
                                  {METHOD_LABELS[pending.method] || pending.method} · Ref. {pending.reference_number || '—'}
                                </p>
                              )}

                              {/* CHANGED (stepT): name of the sender for the staff who check the bank payment */}
                              {pending && pending.method === 'bank_transfer' && pending.sender_name && (
                                <p className="text-ink-secondary">
                                  Sent by {pending.sender_name} · {pending.transfer_date ? formatDate(pending.transfer_date) : '—'}
                                </p>
                              )}

                              {paid && <p className="text-emerald-700 mt-1">Receipt {paid.receipt_number}</p>}

                              {!pending && !paid && inst.status === 'rejected' && rejected?.rejection_reason && (
                                <p className="text-rose-600 mt-1">Rejected: {rejected.rejection_reason}</p>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <Chip value={inst.status} />

                              {pending?.proof_of_payment_url && (
                                <Button size="sm" variant="neutral" onClick={() => viewProof(pending.proof_of_payment_url)}>
                                  View proof
                                </Button>
                              )}

                              {pending && inst.status === 'submitted' && (
                                <>
                                  <Button size="sm" loading={busy} onClick={() => approve(pending, b.id)}>Approve</Button>
                                  <Button
                                    size="sm"
                                    variant="dangerOutline"
                                    onClick={() => { setModalError(''); setRejectReason(''); setRejectTarget({ payment: pending, bookingId: b.id }); }}
                                  >
                                    Reject
                                  </Button>
                                </>
                              )}

                              {paid && (
                                <Button size="sm" variant="secondary" onClick={() => setReceiptId(paid.id)}>View receipt</Button>
                              )}

                              {canRecord && inst.status !== 'submitted' && (
                                <Button
                                  size="sm"
                                  variant="neutral"
                                  onClick={() => { setModalError(''); setRecordMethod('cash'); setRecordRef(''); setRecordTarget({ installment: inst, bookingId: b.id }); }}
                                >
                                  Record payment
                                </Button>
                              )}
                            </div>

                          </div>
                        );
                      })
                    )}

                  </div>
                )}

              </div>
            );
          })}

        </div>
      )}



      <ReceiptModal paymentId={receiptId} onClose={() => setReceiptId(null)} />
      <InvoiceModal bookingId={invoiceBookingId} onClose={() => setInvoiceBookingId(null)} />



      {rejectTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-navy-main/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-softLg">
            <h3 className="text-lg font-bold text-navy-main mb-2">Reject this payment?</h3>
            <p className="text-xs text-ink-muted mb-3">The customer will see this reason and can send a new proof.</p>

            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g. The reference number does not match the screenshot"
              className={inputClass}
            />

            {modalError && <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 mt-3">{modalError}</p>}

            <div className="flex gap-2 mt-4">
              <Button variant="neutral" className="flex-1" onClick={() => setRejectTarget(null)}>Back</Button>
              <Button variant="danger" className="flex-1" loading={busy} onClick={confirmReject}>Reject payment</Button>
            </div>
          </div>
        </div>
      )}



      {recordTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-navy-main/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-softLg">
            <h3 className="text-lg font-bold text-navy-main mb-1">Record a payment</h3>
            <p className="text-xs text-ink-muted mb-4">
              Installment {recordTarget.installment.installment_number} · {formatPeso(recordTarget.installment.amount_due)}.
              This marks it paid and issues a receipt.
            </p>

            <label className="text-xs text-ink-muted block mb-1">Method</label>
            <select value={recordMethod} onChange={(e) => setRecordMethod(e.target.value)} className={`${inputClass} mb-3`}>
              <option value="cash">Cash</option>
              <option value="bank_transfer">Bank transfer</option>
              <option value="e_wallet">E-wallet</option>
            </select>

            <label className="text-xs text-ink-muted block mb-1">Reference number (optional)</label>
            <input value={recordRef} onChange={(e) => setRecordRef(e.target.value)} className={inputClass} />

            {modalError && <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 mt-3">{modalError}</p>}

            <div className="flex gap-2 mt-4">
              <Button variant="neutral" className="flex-1" onClick={() => setRecordTarget(null)}>Back</Button>
              <Button className="flex-1" loading={busy} onClick={confirmRecord}>Record payment</Button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
