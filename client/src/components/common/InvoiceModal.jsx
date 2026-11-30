/*
  UC-4.3 Itinerary and Invoice.
  Shows the current invoice of ONE booking, and the trip itinerary.
  Used by customers (My Bookings) and by staff (Booking Tracking).

  The invoice is made by the database (a trigger). This screen only reads it.
  The database rules (RLS) decide who can read it: the owner of the booking
  and the staff.

  Private data is NOT shown here: no passport, no ID number, no contact number.
*/

import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { supabase } from '../../services/supabaseClient';
import Button from './Button';
import { formatPeso, formatDate } from '../../utils/packageHelpers';



/* The words shown for each invoice status */
const STATUS_LABELS = {
  unpaid: 'Unpaid',
  partially_paid: 'Partially paid',
  paid: 'Paid',
};



/* Make text safe before we put it into the print page */
function esc(value) {
  return String(value === null || value === undefined || value === '' ? '—' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}



/* One line: a label on the left and a value on the right */
function Row({ label, value, strong }) {
  return (
    <div className="flex justify-between gap-4 py-2 border-b border-cloud-200 last:border-0 text-sm">
      <span className="text-ink-muted">{label}</span>
      <span className={'text-right ' + (strong ? 'font-bold text-ink-primary' : 'text-ink-secondary')}>{value}</span>
    </div>
  );
}



export default function InvoiceModal({ bookingId, onClose }) {
  const [invoice, setInvoice] = useState(null);
  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');



  /* Load the invoice and the booking every time a booking is chosen */
  useEffect(function () {
    if (!bookingId) return;

    let stillWanted = true;

    async function load() {
      setInvoice(null);
      setBooking(null);
      setError('');
      setLoading(true);

      /* The newest invoice that is not replaced by a newer one */
      const invoiceResult = await supabase
        .from('invoice')
        .select('id, invoice_number, previous_invoice_no, total_amount, amount_paid, amount_due, status, issued_at')
        .eq('booking_id', bookingId)
        .in('status', ['unpaid', 'partially_paid', 'paid'])
        .order('issued_at', { ascending: false })
        .limit(1);

      const bookingResult = await supabase
        .from('bookings')
        .select('id, reference_no, pax_count, travel_date, booking_status, packages(title, destination, itinerary), customer:profiles!bookings_customer_id_fkey(full_name)')
        .eq('id', bookingId)
        .single();

      /* The window was closed or changed while we were loading */
      if (!stillWanted) return;

      setLoading(false);

      if (invoiceResult.error) {
        setError(invoiceResult.error.message);
        return;
      }

      if (bookingResult.error) {
        setError(bookingResult.error.message);
        return;
      }

      const rows = invoiceResult.data || [];
      setInvoice(rows.length > 0 ? rows[0] : null);
      setBooking(bookingResult.data);
    }

    load();

    return function () {
      stillWanted = false;
    };
  }, [bookingId]);



  /* The itinerary is a list of lines. If it is empty we get an empty list. */
  const itinerary = booking && booking.packages && Array.isArray(booking.packages.itinerary)
    ? booking.packages.itinerary
    : [];

  const reference = booking
    ? (booking.reference_no || String(booking.id).slice(0, 8).toUpperCase())
    : '';



  /* Open a clean page and print it. The person can choose "Save as PDF". */
  function handlePrint() {
    if (!invoice || !booking) return;

    const rows = [
      ['Invoice no.', invoice.invoice_number],
      ['Date issued', formatDate(invoice.issued_at)],
      ['Booking ref.', reference],
      ['Customer', booking.customer ? booking.customer.full_name : ''],
      ['Package', booking.packages ? booking.packages.title : ''],
      ['Destination', booking.packages ? booking.packages.destination : ''],
      ['Travel date', formatDate(booking.travel_date)],
      ['Travelers', booking.pax_count],
      ['Total amount', formatPeso(invoice.total_amount)],
      ['Amount paid', formatPeso(invoice.amount_paid)],
      ['Amount due', formatPeso(invoice.amount_due)],
      ['Status', STATUS_LABELS[invoice.status] || invoice.status],
    ];

    if (invoice.previous_invoice_no) {
      rows.splice(1, 0, ['Replaces invoice', invoice.previous_invoice_no]);
    }

    const itineraryHtml = itinerary.length > 0
      ? '<h2>Itinerary</h2><ol>' + itinerary.map(function (line) { return '<li>' + esc(line) + '</li>'; }).join('') + '</ol>'
      : '';

    const win = window.open('', '_blank', 'width=720,height=900');

    if (!win) {
      setError('Please allow pop-ups to print the invoice.');
      return;
    }

    win.document.write(
      '<!doctype html><html><head><title>Invoice ' + esc(invoice.invoice_number) + '</title>' +
      '<style>' +
      'body{font-family:Arial,Helvetica,sans-serif;color:#0f2540;padding:32px;max-width:640px;margin:auto}' +
      'h1{font-size:20px;margin:0 0 4px} h2{font-size:15px;margin:28px 0 8px} p.sub{margin:0 0 24px;color:#5b6b80;font-size:13px}' +
      'table{width:100%;border-collapse:collapse} td{padding:9px 0;border-bottom:1px solid #e3e9f0;font-size:14px}' +
      'td:first-child{color:#5b6b80;width:45%} td:last-child{text-align:right;font-weight:600}' +
      'ol{padding-left:20px;font-size:14px;line-height:1.6} .foot{margin-top:28px;font-size:12px;color:#5b6b80}' +
      '</style></head><body>' +
      '<h1>SkySurfers Travel and Tours</h1><p class="sub">Invoice</p>' +
      '<table>' + rows.map(function (row) { return '<tr><td>' + esc(row[0]) + '</td><td>' + esc(row[1]) + '</td></tr>'; }).join('') + '</table>' +
      itineraryHtml +
      '<p class="foot">Keep this invoice for your records.</p>' +
      '<script>window.onload=function(){window.print()}<\/script>' +
      '</body></html>'
    );

    win.document.close();
  }



  if (!bookingId) return null;



  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-navy-main/50 backdrop-blur-sm">

      <div className="bg-white rounded-2xl max-w-md w-full max-h-[92vh] overflow-y-auto shadow-softLg">

        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-cloud-200">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-sky-primary">Invoice</p>
            <h2 className="text-lg font-bold text-ink-primary">{invoice ? invoice.invoice_number : 'Invoice'}</h2>
          </div>

          <button onClick={onClose} aria-label="Close" className="p-2 rounded-full text-ink-secondary hover:text-brand-red transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>



        <div className="px-6 py-4">

          {loading && <p className="text-sm text-ink-secondary py-6 text-center">Loading invoice…</p>}

          {error && (
            <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 mb-3">{error}</p>
          )}

          {!loading && !error && booking && !invoice && (
            <p className="text-sm text-ink-secondary py-6 text-center">There is no invoice for this booking yet.</p>
          )}

          {invoice && booking && (
            <>
              {invoice.previous_invoice_no && (
                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-3">
                  This invoice replaces invoice {invoice.previous_invoice_no}, because the booking was changed.
                </p>
              )}

              <Row label="Date issued" value={formatDate(invoice.issued_at)} />
              <Row label="Booking ref." value={reference} />
              <Row label="Customer" value={booking.customer ? booking.customer.full_name : '—'} />
              <Row label="Package" value={booking.packages ? booking.packages.title : '—'} />
              <Row label="Travel date" value={formatDate(booking.travel_date)} />
              <Row label="Travelers" value={booking.pax_count} />
              <Row label="Total amount" value={formatPeso(invoice.total_amount)} />
              <Row label="Amount paid" value={formatPeso(invoice.amount_paid)} />
              <Row label="Amount due" value={formatPeso(invoice.amount_due)} strong />
              <Row label="Status" value={STATUS_LABELS[invoice.status] || invoice.status} />

              {booking.booking_status === 'cancelled' && (
                <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 mt-3">
                  This booking is cancelled.
                </p>
              )}

              <div className="mt-5">
                <h3 className="text-sm font-bold text-navy-main mb-2">Itinerary</h3>

                {itinerary.length === 0 && (
                  <p className="text-xs text-ink-muted">No itinerary has been added for this package.</p>
                )}

                {itinerary.length > 0 && (
                  <ol className="list-decimal pl-5 space-y-1 text-sm text-ink-secondary">
                    {itinerary.map(function (line, index) {
                      return <li key={index}>{line}</li>;
                    })}
                  </ol>
                )}
              </div>

              <div className="flex justify-end gap-2 mt-6 print:hidden">
                <Button variant="secondary" size="sm" onClick={onClose}>Close</Button>
                <Button size="sm" onClick={handlePrint}>Print / Save as PDF</Button>
              </div>
            </>
          )}

        </div>
      </div>
    </div>
  );
}
