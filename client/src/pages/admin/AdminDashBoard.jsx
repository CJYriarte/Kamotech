import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../services/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { formatPeso, formatDate } from '../../utils/packageHelpers';



/*
  CHANGED (stepL) - what is new in this file:
  1. NEW: three charts (bookings per month, collected per month, booking status).
     They are drawn with plain HTML and SVG, so no new package is needed.
     The data comes from the same tables as before. The database rules (RLS)
     still decide what the person can read. Nothing is written to the database.
  2. REMOVED: the lists "Packages almost sold out" and "Packages closing in 14 days"
     (and the two database queries for them). You can still manage packages
     on the Manage Packages page.
  3. The count cards and the two queues (payments to review, overdue) are the same.
  4. CHANGED (stepL, update 2): when the mouse is over a bar or a part of the donut,
     the chart shows the data (month, number or amount, percent). The charts are
     taller and the cards use the full space.
*/



// A count query that never crashes the page: on any error it returns 0.
const countOf = async (query) => {
  const { count, error } = await query;
  return error ? 0 : count || 0;
};



/* CHANGED (stepL): month names and colors for the charts */
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const STATUS_COLORS = {
  pending: '#f59e0b',
  confirmed: '#10b981',
  cancelled: '#f43f5e',
  completed: '#0ea5e9',
};

/* CHANGED (stepL, update 2): full month names for the hover box, and a taller chart */
const MONTH_FULL_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const CHART_HEIGHT = 200;



/*
  CHANGED (stepL): make a list of the last 6 months (the oldest first).
  Each item has the label, the start and the end of the month, and a value.
*/
function getLastSixMonths() {
  const list = [];
  const now = new Date();

  for (let i = 5; i >= 0; i--) {
    const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);

    list.push({
      label: MONTH_NAMES[start.getMonth()],
      fullLabel: MONTH_FULL_NAMES[start.getMonth()] + ' ' + start.getFullYear(),
      start: start,
      end: end,
      value: 0,
    });
  }

  return list;
}



/* CHANGED (stepL): a bar chart. items = [{ label, value }]. isMoney shows the values as pesos. */
function BarChart({ title, note, items, isMoney, unitName, barColor }) {
  /* CHANGED (stepL, update 2): which bar the mouse is on (null = none) */
  const [hoveredIndex, setHoveredIndex] = useState(null);

  let biggest = 0;

  for (let i = 0; i < items.length; i++) {
    if (items[i].value > biggest) {
      biggest = items[i].value;
    }
  }

  /* Work out the height of every bar in pixels */
  const bars = [];

  for (let i = 0; i < items.length; i++) {
    let height = 0;

    if (biggest > 0 && items[i].value > 0) {
      height = Math.round((items[i].value / biggest) * CHART_HEIGHT);

      if (height < 4) {
        height = 4;
      }
    }

    bars.push({ label: items[i].label, fullLabel: items[i].fullLabel, value: items[i].value, height: height });
  }

  return (
    <div className="bg-white border border-cyan-pale rounded-xl shadow-soft p-5 h-full flex flex-col">

      <h2 className="font-bold text-navy-main">{title}</h2>
      <p className="text-xs text-ink-muted mb-4">{note}</p>

      {biggest === 0 ? (
        <p className="text-sm text-ink-muted flex-1 flex items-center justify-center">No data yet.</p>
      ) : (
        <div className="flex-1 flex items-end gap-3 pt-14">
          {bars.map((bar, index) => (
            <div
              key={index}
              className="relative flex-1 min-w-0 flex flex-col items-center justify-end cursor-pointer"
              tabIndex={0}
              onMouseEnter={() => setHoveredIndex(index)}
              onMouseLeave={() => setHoveredIndex(null)}
              onFocus={() => setHoveredIndex(index)}
              onBlur={() => setHoveredIndex(null)}
            >

              {/* CHANGED (stepL, update 2): the hover box */}
              {hoveredIndex === index && (
                <div role="tooltip" className="absolute bottom-full mb-6 z-10 bg-navy-main text-white text-xs rounded-lg px-3 py-2 whitespace-nowrap shadow-softLg">
                  <p className="font-semibold">{bar.fullLabel || bar.label}</p>
                  <p>{isMoney ? formatPeso(bar.value) : bar.value + ' ' + (unitName || '')}</p>
                </div>
              )}

              <span className="text-[10px] font-semibold text-ink-secondary mb-1 truncate max-w-full">
                {isMoney ? formatPeso(bar.value) : bar.value}
              </span>

              <div
                className={`w-full rounded-t transition-opacity ${barColor} ${hoveredIndex !== null && hoveredIndex !== index ? 'opacity-50' : ''}`}
                style={{ height: bar.height + 'px' }}
              />

              <span className="text-xs text-ink-muted mt-1">{bar.label}</span>
            </div>
          ))}
        </div>
      )}

    </div>
  );
}



/* CHANGED (stepL): a donut chart. items = [{ label, value, color }]. */
function DonutChart({ title, note, items }) {
  /* CHANGED (stepL, update 2): which part the mouse is on (null = none) */
  const [hoveredIndex, setHoveredIndex] = useState(null);

  let total = 0;

  for (let i = 0; i < items.length; i++) {
    total = total + items[i].value;
  }

  /* Work out where every piece starts. The whole ring is 100 units long. */
  const pieces = [];
  let used = 0;

  for (let i = 0; i < items.length; i++) {
    let percent = 0;

    if (total > 0) {
      percent = (items[i].value / total) * 100;
    }

    pieces.push({
      label: items[i].label,
      value: items[i].value,
      color: items[i].color,
      percent: percent,
      offset: 25 - used,
    });

    used = used + percent;
  }

  return (
    <div className="bg-white border border-cyan-pale rounded-xl shadow-soft p-5 h-full flex flex-col">

      <h2 className="font-bold text-navy-main">{title}</h2>
      <p className="text-xs text-ink-muted mb-4">{note}</p>

      {total === 0 ? (
        <p className="text-sm text-ink-muted flex-1 flex items-center justify-center">No data yet.</p>
      ) : (
        <div className="flex-1 flex items-center justify-center gap-6 flex-wrap">

          <svg viewBox="0 0 42 42" className="w-48 h-48 shrink-0" role="img" aria-label={title}>
            <circle cx="21" cy="21" r="15.91549431" fill="transparent" stroke="#e5eaf2" strokeWidth="6" />

            {pieces.map((piece, index) => (
              piece.value > 0 ? (
                <circle
                  key={index}
                  cx="21"
                  cy="21"
                  r="15.91549431"
                  fill="transparent"
                  stroke={piece.color}
                  strokeWidth={hoveredIndex === index ? 7.5 : 6}
                  strokeOpacity={hoveredIndex !== null && hoveredIndex !== index ? 0.45 : 1}
                  strokeDasharray={piece.percent + ' ' + (100 - piece.percent)}
                  strokeDashoffset={piece.offset}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredIndex(index)}
                  onMouseLeave={() => setHoveredIndex(null)}
                />
              ) : null
            ))}

            {/* CHANGED (stepL, update 2): the middle shows the total, or the part under the mouse */}
            <text x="21" y="21.5" textAnchor="middle" fontSize="7" fontWeight="bold" fill="#0b2a5b">
              {hoveredIndex === null ? total : pieces[hoveredIndex].value}
            </text>
            <text x="21" y="26" textAnchor="middle" fontSize="2.8" fill="#5b6b86">
              {hoveredIndex === null
                ? 'bookings'
                : pieces[hoveredIndex].label + ' · ' + (Math.round(pieces[hoveredIndex].percent * 10) / 10) + '%'}
            </text>
          </svg>

          <ul className="space-y-2 text-sm min-w-0">
            {pieces.map((piece, index) => (
              <li
                key={index}
                className={`flex items-center gap-2 cursor-pointer rounded px-1 ${hoveredIndex === index ? 'bg-cloud-50' : ''}`}
                onMouseEnter={() => setHoveredIndex(index)}
                onMouseLeave={() => setHoveredIndex(null)}
              >
                <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: piece.color }} />
                <span className="text-ink-secondary capitalize">{piece.label}</span>
                <span className="font-semibold text-ink-primary">{piece.value}</span>
              </li>
            ))}
          </ul>

        </div>
      )}

    </div>
  );
}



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
  /* CHANGED (stepL): the lowSlots and expiring lists were removed. These are the chart data. */
  const [bookingsPerMonth, setBookingsPerMonth] = useState([]);
  const [collectedPerMonth, setCollectedPerMonth] = useState([]);
  const [statusCounts, setStatusCounts] = useState([]);



  useEffect(() => { load(); }, []);



  const load = async () => {
    setLoading(true);

    // Mark late installments first so the numbers below are fresh
    await supabase.rpc('mark_overdue_installments');

    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();

    /* CHANGED (stepL): the last 6 months for the charts */
    const months = getLastSixMonths();

    const instSelect =
      'id, amount_due, due_date, installment_number, bookings(id, packages(title), customer:profiles!bookings_customer_id_fkey(full_name))';

    const [
      pendingBookings, toReviewCount, overdueCount, openInquiries, activePackages,
      paidRows, reviewRows, overdueRows,
      pendingCount, confirmedCount, cancelledCount, completedCount,
      chartPaidRows,
    ] = await Promise.all([
      countOf(supabase.from('bookings').select('id', { count: 'exact', head: true }).eq('booking_status', 'pending')),
      countOf(supabase.from('payment_installments').select('id', { count: 'exact', head: true }).eq('status', 'submitted')),
      countOf(supabase.from('payment_installments').select('id', { count: 'exact', head: true }).eq('status', 'overdue')),
      countOf(supabase.from('inquiries').select('id', { count: 'exact', head: true }).eq('status', 'open')),
      countOf(supabase.from('packages').select('id', { count: 'exact', head: true }).eq('status', 'published').eq('is_active', true)),
      supabase.from('payments').select('amount').eq('status', 'paid').gte('paid_at', monthStart),
      supabase.from('payment_installments').select(instSelect).eq('status', 'submitted').order('due_date').limit(5),
      supabase.from('payment_installments').select(instSelect).eq('status', 'overdue').order('due_date').limit(5),
      /* CHANGED (stepL): booking status counts for the donut chart */
      countOf(supabase.from('bookings').select('id', { count: 'exact', head: true }).eq('booking_status', 'pending')),
      countOf(supabase.from('bookings').select('id', { count: 'exact', head: true }).eq('booking_status', 'confirmed')),
      countOf(supabase.from('bookings').select('id', { count: 'exact', head: true }).eq('booking_status', 'cancelled')),
      countOf(supabase.from('bookings').select('id', { count: 'exact', head: true }).eq('booking_status', 'completed')),

      /* CHANGED (stepL): paid payments of the last 6 months (at most 5000 rows) */
      supabase.from('payments').select('amount, paid_at').eq('status', 'paid').gte('paid_at', months[0].start.toISOString()).limit(5000),
    ]);

    /* CHANGED (stepL): one count of bookings for each of the last 6 months */
    const monthCountPromises = [];

    for (let i = 0; i < months.length; i++) {
      monthCountPromises.push(
        countOf(
          supabase.from('bookings').select('id', { count: 'exact', head: true })
            .gte('created_at', months[i].start.toISOString())
            .lt('created_at', months[i].end.toISOString())
        )
      );
    }

    const monthlyBookingCounts = await Promise.all(monthCountPromises);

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

    /* CHANGED (stepL): fill the chart data */
    const bookingBars = [];
    const collectedBars = [];

    for (let i = 0; i < months.length; i++) {
      bookingBars.push({ label: months[i].label, fullLabel: months[i].fullLabel, value: monthlyBookingCounts[i] });
      collectedBars.push({ label: months[i].label, fullLabel: months[i].fullLabel, start: months[i].start, end: months[i].end, value: 0 });
    }

    const chartRows = chartPaidRows.data || [];

    for (let i = 0; i < chartRows.length; i++) {
      const paidDate = new Date(chartRows[i].paid_at);

      for (let j = 0; j < collectedBars.length; j++) {
        if (paidDate >= collectedBars[j].start && paidDate < collectedBars[j].end) {
          collectedBars[j].value = collectedBars[j].value + Number(chartRows[i].amount || 0);
        }
      }
    }

    setBookingsPerMonth(bookingBars);
    setCollectedPerMonth(collectedBars);
    setStatusCounts([
      { label: 'pending', value: pendingCount, color: STATUS_COLORS.pending },
      { label: 'confirmed', value: confirmedCount, color: STATUS_COLORS.confirmed },
      { label: 'cancelled', value: cancelledCount, color: STATUS_COLORS.cancelled },
      { label: 'completed', value: completedCount, color: STATUS_COLORS.completed },
    ]);

    setLoading(false);
  };



  const who = (row) => row.bookings?.customer?.full_name || 'Customer';
  const what = (row) => row.bookings?.packages?.title || 'Package';



  return (
    <div className="staff-dashboard p-4 lg:p-5 space-y-5">

      <div>
        <h1 className="text-2xl font-bold text-navy-main">Admin Operations Dashboard</h1>
        <p className="text-sm text-ink-secondary">
          Hello, {profile?.full_name || 'team'}. Here is what needs attention today.
        </p>
      </div>



      <div className="grid grid-cols-2 md:grid-cols-3 2xl:grid-cols-6 gap-4">
        <StatCard label="Pending bookings" value={loading ? '…' : stats.pendingBookings} accent="border-amber-400" to="/admin/bookings" />
        <StatCard label="Payments to review" value={loading ? '…' : stats.toReview} accent="border-violet-400" to="/admin/bookings" />
        <StatCard label="Overdue payments" value={loading ? '…' : stats.overdue} accent="border-rose-400" to="/admin/bookings" />
        <StatCard label="Open inquiries" value={loading ? '…' : stats.openInquiries} accent="border-emerald-400" to="/admin/inquiries" />
        <StatCard label="Active packages" value={loading ? '…' : stats.activePackages} accent="border-sky-primary" to="/admin/packages" />
        <StatCard label="Collected this month" value={loading ? '…' : formatPeso(stats.collected)} accent="border-sky-deep" />
      </div>



      {/* CHANGED (stepL): NEW charts row */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">

        <BarChart
          title="Bookings per month"
          note="Number of bookings made in the last 6 months."
          items={bookingsPerMonth}
          unitName="bookings"
          barColor="bg-sky-primary"
        />

        <BarChart
          title="Collected per month"
          note="Paid payments of the last 6 months."
          items={collectedPerMonth}
          isMoney
          barColor="bg-emerald-500"
        />

        <DonutChart
          title="Booking status"
          note="All bookings, by status."
          items={statusCounts}
        />

      </div>



      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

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

        {/* CHANGED (stepL): the cards "Packages almost sold out" and "Packages closing in 14 days" were removed */}

      </div>

    </div>
  );
}
