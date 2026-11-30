/*
  AdminReportsPage.jsx   (Route: /admin/reports, for CSR and Admin)
  UC-5.3 Dashboard and Reports: the staff choose a period and see
  the bookings and the payments in that period.

  What this page does:
  - Period buttons: today, last 7 days, this month, last month,
    this year, or custom dates.
  - Numbers: bookings, travelers, money collected, overdue payments.
  - Bookings for each status, and the most booked packages.
  - Export CSV (bookings or payments) and Print / Save as PDF.

  Privacy: the report and the CSV files do NOT contain passport numbers,
  ID numbers, contact numbers or customer names. Only totals and
  package names. The database rules (RLS) still decide who can read the data.
*/

import React, { useEffect, useRef, useState } from 'react';
import { supabase } from '../../services/supabaseClient';
import Button from '../../components/common/Button';
import { formatPeso, formatDate } from '../../utils/packageHelpers';
import {
  PERIOD_OPTIONS,
  getPeriodRange,
  sumAmounts,
  countByStatus,
  topPackages,
  makeCsv,
  downloadCsv,
} from '../../utils/reportHelpers';



/* The most rows we read for one report */
const MAX_ROWS = 5000;



/* One number card */
function NumberCard({ label, value, hint }) {
  return (
    <div className="bg-white rounded-xl border border-cyan-pale shadow-soft p-5">
      <p className="text-sm text-ink-secondary">{label}</p>
      <p className="text-2xl font-bold text-navy-main mt-1">{value}</p>
      {hint && <p className="text-xs text-ink-muted mt-1">{hint}</p>}
    </div>
  );
}



export default function AdminReportsPage() {
  const [periodKey, setPeriodKey] = useState('thisMonth');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [bookings, setBookings] = useState([]);
  const [payments, setPayments] = useState([]);
  const [overdue, setOverdue] = useState([]);
  const [range, setRange] = useState(null);

  /* Used to ignore an old answer when a newer request was made */
  const requestNumber = useRef(0);



  /* Load the data again every time the period changes */
  useEffect(function () {
    loadReport();
  }, [periodKey, customFrom, customTo]);



  async function loadReport() {
    const thisRequest = requestNumber.current + 1;
    requestNumber.current = thisRequest;

    const periodRange = getPeriodRange(periodKey, customFrom, customTo, new Date());

    /* Custom dates that are empty or in the wrong order */
    if (!periodRange) {
      setRange(null);
      setBookings([]);
      setPayments([]);
      setOverdue([]);
      setLoading(false);
      setError(periodKey === 'custom' ? 'Choose a start date and an end date. The end date must not be before the start date.' : '');
      return;
    }

    setLoading(true);
    setError('');

    const startText = periodRange.start.toISOString();
    const endText = periodRange.end.toISOString();

    /* Mark late installments first, so the overdue numbers are fresh */
    await supabase.rpc('mark_overdue_installments');

    const results = await Promise.all([
      supabase
        .from('bookings')
        .select('id, booking_status, payment_status, total_amount, pax_count, travel_date, created_at, packages(title)')
        .gte('created_at', startText)
        .lt('created_at', endText)
        .order('created_at', { ascending: false })
        .limit(MAX_ROWS),

      supabase
        .from('payments')
        .select('id, amount, method, status, paid_at, receipt_number')
        .eq('status', 'paid')
        .gte('paid_at', startText)
        .lt('paid_at', endText)
        .order('paid_at', { ascending: false })
        .limit(MAX_ROWS),

      supabase
        .from('payment_installments')
        .select('id, amount_due, due_date')
        .eq('status', 'overdue')
        .gte('due_date', periodRange.fromText)
        .lte('due_date', periodRange.toText)
        .limit(MAX_ROWS),
    ]);

    /* A newer request was made, so this answer is old. Ignore it. */
    if (thisRequest !== requestNumber.current) return;

    const firstError = results.find(function (result) { return result.error; });

    if (firstError) {
      setError(firstError.error.message);
      setLoading(false);
      return;
    }

    setRange(periodRange);
    setBookings(results[0].data || []);
    setPayments(results[1].data || []);
    setOverdue(results[2].data || []);
    setLoading(false);
  }



  /* The numbers shown on the page */
  const statusCounts = countByStatus(bookings);
  const bestPackages = topPackages(bookings, 5);

  const activeBookings = bookings.filter(function (booking) {
    return booking.booking_status !== 'cancelled';
  });

  const travelerCount = activeBookings.reduce(function (total, booking) {
    return total + (Number(booking.pax_count) || 0);
  }, 0);

  const collected = sumAmounts(payments, 'amount');
  const bookedValue = sumAmounts(activeBookings, 'total_amount');
  const overdueAmount = sumAmounts(overdue, 'amount_due');

  const reachedLimit = bookings.length >= MAX_ROWS || payments.length >= MAX_ROWS;



  /* Export the bookings as a CSV file */
  function exportBookings() {
    if (!range) return;

    const rows = bookings.map(function (booking) {
      return {
        created: formatDate(booking.created_at),
        package: booking.packages ? booking.packages.title : '',
        travelDate: booking.travel_date ? formatDate(booking.travel_date) : '',
        travelers: booking.pax_count,
        total: booking.total_amount,
        bookingStatus: booking.booking_status,
        paymentStatus: booking.payment_status,
      };
    });

    const csv = makeCsv(
      [
        { key: 'created', label: 'Date booked' },
        { key: 'package', label: 'Package' },
        { key: 'travelDate', label: 'Travel date' },
        { key: 'travelers', label: 'Travelers' },
        { key: 'total', label: 'Total amount' },
        { key: 'bookingStatus', label: 'Booking status' },
        { key: 'paymentStatus', label: 'Payment status' },
      ],
      rows
    );

    downloadCsv('skysurfers-bookings-' + range.fromText + '_to_' + range.toText + '.csv', csv);
  }



  /* Export the payments as a CSV file */
  function exportPayments() {
    if (!range) return;

    const rows = payments.map(function (payment) {
      return {
        paidAt: formatDate(payment.paid_at),
        receipt: payment.receipt_number,
        method: payment.method,
        amount: payment.amount,
      };
    });

    const csv = makeCsv(
      [
        { key: 'paidAt', label: 'Date paid' },
        { key: 'receipt', label: 'Receipt number' },
        { key: 'method', label: 'Method' },
        { key: 'amount', label: 'Amount' },
      ],
      rows
    );

    downloadCsv('skysurfers-payments-' + range.fromText + '_to_' + range.toText + '.csv', csv);
  }



  return (
    <div className="p-6 space-y-6">

      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-main">Reports</h1>

          <p className="text-sm text-ink-secondary mt-1">
            {range
              ? 'Period: ' + formatDate(range.fromText) + ' to ' + formatDate(range.toText)
              : 'Choose a period to see the report.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2 print:hidden">
          <Button variant="secondary" size="sm" onClick={exportBookings} disabled={!range || loading}>
            Export bookings (CSV)
          </Button>

          <Button variant="secondary" size="sm" onClick={exportPayments} disabled={!range || loading}>
            Export payments (CSV)
          </Button>

          <Button size="sm" onClick={function () { window.print(); }} disabled={!range || loading}>
            Print / Save as PDF
          </Button>
        </div>
      </div>



      {/* Period buttons */}
      <div className="space-y-3 print:hidden">
        <div className="flex flex-wrap gap-2">
          {PERIOD_OPTIONS.map(function (option) {
            const active = periodKey === option.key;

            return (
              <button
                key={option.key}
                onClick={function () { setPeriodKey(option.key); }}
                className={'px-4 py-2 rounded-lg text-sm font-semibold ' + (active ? 'bg-sky-primary text-white' : 'bg-white border border-cyan-pale text-ink-secondary hover:border-sky-primary')}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        {periodKey === 'custom' && (
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-xs text-ink-secondary">
              From
              <input
                type="date"
                value={customFrom}
                onChange={function (e) { setCustomFrom(e.target.value); }}
                aria-label="From date"
                className="block mt-1 border border-cyan-pale rounded-lg px-3 py-2 text-sm"
              />
            </label>

            <label className="text-xs text-ink-secondary">
              To
              <input
                type="date"
                value={customTo}
                onChange={function (e) { setCustomTo(e.target.value); }}
                aria-label="To date"
                className="block mt-1 border border-cyan-pale rounded-lg px-3 py-2 text-sm"
              />
            </label>
          </div>
        )}
      </div>



      {error && (
        <p className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-4 py-2">{error}</p>
      )}

      {reachedLimit && (
        <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-4 py-2">
          This period has a very large number of records. Only the first {MAX_ROWS} are shown. Choose a shorter period.
        </p>
      )}

      {loading && <p className="text-sm text-ink-secondary">Loading…</p>}



      {!loading && range && (
        <>
          {/* The numbers */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <NumberCard label="Bookings" value={activeBookings.length} hint={statusCounts.cancelled + ' cancelled (not counted)'} />
            <NumberCard label="Travelers" value={travelerCount} hint="From bookings that are not cancelled" />
            <NumberCard label="Money collected" value={formatPeso(collected)} hint={payments.length + ' paid payments'} />
            <NumberCard label="Overdue payments" value={overdue.length} hint={formatPeso(overdueAmount) + ' not paid yet'} />
          </div>

          <p className="text-xs text-ink-muted">
            Value of bookings made in this period: {formatPeso(bookedValue)}
          </p>



          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

            {/* Bookings for each status */}
            <div className="bg-white rounded-xl border border-cyan-pale shadow-soft p-5">
              <h2 className="font-bold text-navy-main mb-3">Bookings by status</h2>

              <table className="w-full text-sm">
                <tbody className="divide-y divide-cyan-pale">
                  <tr><td className="py-2 text-ink-secondary">Pending</td><td className="py-2 text-right font-semibold">{statusCounts.pending}</td></tr>
                  <tr><td className="py-2 text-ink-secondary">Confirmed</td><td className="py-2 text-right font-semibold">{statusCounts.confirmed}</td></tr>
                  <tr><td className="py-2 text-ink-secondary">Completed</td><td className="py-2 text-right font-semibold">{statusCounts.completed}</td></tr>
                  <tr><td className="py-2 text-ink-secondary">Cancelled</td><td className="py-2 text-right font-semibold">{statusCounts.cancelled}</td></tr>
                </tbody>
              </table>
            </div>



            {/* Most booked packages */}
            <div className="bg-white rounded-xl border border-cyan-pale shadow-soft p-5">
              <h2 className="font-bold text-navy-main mb-3">Most booked packages</h2>

              {bestPackages.length === 0 && (
                <p className="text-sm text-ink-muted">No bookings in this period.</p>
              )}

              {bestPackages.length > 0 && (
                <table className="w-full text-sm">
                  <thead className="text-left text-ink-secondary">
                    <tr>
                      <th className="py-2 font-medium">Package</th>
                      <th className="py-2 font-medium text-right">Bookings</th>
                      <th className="py-2 font-medium text-right">Travelers</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-cyan-pale">
                    {bestPackages.map(function (item) {
                      return (
                        <tr key={item.title}>
                          <td className="py-2 text-ink-primary">{item.title}</td>
                          <td className="py-2 text-right font-semibold">{item.bookings}</td>
                          <td className="py-2 text-right">{item.travelers}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

          </div>
        </>
      )}

    </div>
  );
}
