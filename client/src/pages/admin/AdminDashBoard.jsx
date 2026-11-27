import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../services/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { formatPeso, formatDate } from '../../utils/packageHelpers';



// A count query that never crashes the page: on any error it returns 0.
const countOf = async (query) => {
  const { count, error } = await query;
  return error ? 0 : count || 0;
};



function StatCard({ label, value, hint, accent, to }) {
  const body = (
    <div className={`bg-white rounded-xl p-5 shadow-soft border-l-4 ${accent} h-full hover:shadow-softLg transition-shadow`}>
      <p className="text-sm text-ink-secondary mb-1">{label}</p>
      <p className="text-3xl font-bold text-navy-main">{value}</p>
      {hint && <p className="text-xs text-ink-muted mt-1">{hint}</p>}
    </div>
  );

  return to ? <Link to={to}>{body}</Link> : body;
}



function QueueCard({ title, to, linkLabel, empty, children, count }) {
  return (
    <div className="bg-white border border-cyan-pale rounded-xl shadow-soft p-5">

      <div className="flex items-center justify-between gap-3 mb-3">
        <h2 className="font-bold text-navy-main">
          {title} {count > 0 && <span className="ml-1 text-xs bg-sky-primary text-white rounded-full px-2 py-0.5">{count}</span>}
        </h2>

        {to && <Link to={to} className="text-xs font-semibold text-sky-primary hover:underline">{linkLabel}</Link>}
      </div>

      {count === 0 ? <p className="text-sm text-ink-muted">{empty}</p> : <ul className="space-y-2">{children}</ul>}

    </div>
  );
}



export default function AdminDashboard() {
  const { profile } = useAuth();

  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    pendingBookings: 0, toReview: 0, overdue: 0, openInquiries: 0, activePackages: 0, collected: 0,
  });
  const [toReview, setToReview] = useState([]);
  const [overdue, setOverdue] = useState([]);
  const [lowSlots, setLowSlots] = useState([]);
  const [expiring, setExpiring] = useState([]);



  useEffect(() => { load(); }, []);



  const load = async () => {
    setLoading(true);

    // Mark late installments first so the numbers below are fresh
    await supabase.rpc('mark_overdue_installments');

    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
    const in14 = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();

    const instSelect =
      'id, amount_due, due_date, installment_number, bookings(id, packages(title), customer:profiles!bookings_customer_id_fkey(full_name))';

    const [
      pendingBookings, toReviewCount, overdueCount, openInquiries, activePackages,
      paidRows, reviewRows, overdueRows, lowRows, expiringRows,
    ] = await Promise.all([
      countOf(supabase.from('bookings').select('id', { count: 'exact', head: true }).eq('booking_status', 'pending')),
      countOf(supabase.from('payment_installments').select('id', { count: 'exact', head: true }).eq('status', 'submitted')),
      countOf(supabase.from('payment_installments').select('id', { count: 'exact', head: true }).eq('status', 'overdue')),
      countOf(supabase.from('inquiries').select('id', { count: 'exact', head: true }).eq('status', 'open')),
      countOf(supabase.from('packages').select('id', { count: 'exact', head: true }).eq('status', 'published').eq('is_active', true)),
      supabase.from('payments').select('amount').eq('status', 'paid').gte('paid_at', monthStart),
      supabase.from('payment_installments').select(instSelect).eq('status', 'submitted').order('due_date').limit(5),
      supabase.from('payment_installments').select(instSelect).eq('status', 'overdue').order('due_date').limit(5),
      supabase.from('packages').select('id, title, slots_remaining, total_slots').eq('status', 'published').eq('is_active', true).not('slots_remaining', 'is', null).lte('slots_remaining', 5).order('slots_remaining').limit(5),
      supabase.from('packages').select('id, title, expires_at').eq('status', 'published').eq('is_active', true).not('expires_at', 'is', null).gte('expires_at', now.toISOString()).lte('expires_at', in14).order('expires_at').limit(5),
    ]);

    const collected = (paidRows.data || []).reduce((sum, p) => sum + Number(p.amount || 0), 0);

    setStats({
      pendingBookings,
      toReview: toReviewCount,
      overdue: overdueCount,
      openInquiries,
      activePackages,
      collected,
    });

    setToReview(reviewRows.data || []);
    setOverdue(overdueRows.data || []);
    setLowSlots(lowRows.data || []);
    setExpiring(expiringRows.data || []);
    setLoading(false);
  };



  const who = (row) => row.bookings?.customer?.full_name || 'Customer';
  const what = (row) => row.bookings?.packages?.title || 'Package';



  return (
    <div className="p-6 space-y-6">

      <div>
        <h1 className="text-2xl font-bold text-navy-main">Admin Operations Dashboard</h1>
        <p className="text-sm text-ink-secondary">
          Hello, {profile?.full_name || 'team'}. Here is what needs attention today.
        </p>
      </div>



      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <StatCard label="Pending bookings" value={loading ? '…' : stats.pendingBookings} accent="border-amber-400" to="/admin/bookings" />
        <StatCard label="Payments to review" value={loading ? '…' : stats.toReview} accent="border-violet-400" to="/admin/bookings" />
        <StatCard label="Overdue payments" value={loading ? '…' : stats.overdue} accent="border-rose-400" to="/admin/bookings" />
        <StatCard label="Open inquiries" value={loading ? '…' : stats.openInquiries} accent="border-emerald-400" to="/admin/inquiries" />
        <StatCard label="Active packages" value={loading ? '…' : stats.activePackages} accent="border-sky-primary" to="/admin/packages" />
        <StatCard label="Collected this month" value={loading ? '…' : formatPeso(stats.collected)} accent="border-sky-deep" />
      </div>



      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">

        <QueueCard
          title="Payments waiting for review"
          count={toReview.length}
          to="/admin/bookings"
          linkLabel="Open Booking Tracking"
          empty="Nothing to review right now."
        >
          {toReview.map((row) => (
            <li key={row.id} className="flex items-center justify-between gap-3 text-sm bg-cloud-50 rounded-lg px-3 py-2">
              <span className="min-w-0">
                <span className="font-semibold text-ink-primary block truncate">{who(row)}</span>
                <span className="text-xs text-ink-muted block truncate">{what(row)} · Installment {row.installment_number}</span>
              </span>
              <span className="font-semibold text-ink-primary shrink-0">{formatPeso(row.amount_due)}</span>
            </li>
          ))}
        </QueueCard>



        <QueueCard
          title="Overdue installments"
          count={overdue.length}
          to="/admin/bookings"
          linkLabel="Open Booking Tracking"
          empty="No overdue payments."
        >
          {overdue.map((row) => (
            <li key={row.id} className="flex items-center justify-between gap-3 text-sm bg-rose-50 rounded-lg px-3 py-2">
              <span className="min-w-0">
                <span className="font-semibold text-ink-primary block truncate">{who(row)}</span>
                <span className="text-xs text-rose-600 block truncate">{what(row)} · was due {formatDate(row.due_date)}</span>
              </span>
              <span className="font-semibold text-ink-primary shrink-0">{formatPeso(row.amount_due)}</span>
            </li>
          ))}
        </QueueCard>



        <QueueCard
          title="Packages almost sold out"
          count={lowSlots.length}
          to="/admin/packages"
          linkLabel="Manage packages"
          empty="No package is running low on slots."
        >
          {lowSlots.map((pkg) => (
            <li key={pkg.id} className="flex items-center justify-between gap-3 text-sm bg-cloud-50 rounded-lg px-3 py-2">
              <Link to={`/admin/packages/${pkg.id}/edit`} className="font-semibold text-ink-primary truncate hover:text-sky-primary">{pkg.title}</Link>
              <span className={`text-xs font-bold shrink-0 ${pkg.slots_remaining === 0 ? 'text-rose-600' : 'text-amber-600'}`}>
                {pkg.slots_remaining === 0 ? 'Sold out' : `${pkg.slots_remaining} left`}
              </span>
            </li>
          ))}
        </QueueCard>



        <QueueCard
          title="Packages closing in 14 days"
          count={expiring.length}
          to="/admin/packages"
          linkLabel="Manage packages"
          empty="No package is about to close."
        >
          {expiring.map((pkg) => (
            <li key={pkg.id} className="flex items-center justify-between gap-3 text-sm bg-cloud-50 rounded-lg px-3 py-2">
              <Link to={`/admin/packages/${pkg.id}/edit`} className="font-semibold text-ink-primary truncate hover:text-sky-primary">{pkg.title}</Link>
              <span className="text-xs text-ink-muted shrink-0">{formatDate(String(pkg.expires_at).slice(0, 10))}</span>
            </li>
          ))}
        </QueueCard>

      </div>

    </div>
  );
}