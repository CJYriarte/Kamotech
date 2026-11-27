import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { supabase } from '../../services/supabaseClient';
import Button from './Button';
import { formatPeso, formatDate } from '../../utils/packageHelpers';
import { METHOD_LABELS } from '../../utils/paymentAccounts';



const esc = (value) =>
  String(value ?? '—')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');



function Row({ label, value, strong = false }) {
  return (
    <div className="flex justify-between gap-4 py-2 border-b border-cloud-200 last:border-0 text-sm">
      <span className="text-ink-muted">{label}</span>
      <span className={`text-right ${strong ? 'font-bold text-ink-primary' : 'text-ink-secondary'}`}>{value}</span>
    </div>
  );
}



// Shows the official receipt for ONE approved payment.
// Used by customers (My Bookings) and by staff (Booking Tracking).
export default function ReceiptModal({ paymentId, onClose }) {
  const [receipt, setReceipt] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);



  useEffect(() => {
    if (!paymentId) return;

    setReceipt(null);
    setError('');
    setLoading(true);

    supabase.rpc('get_receipt', { p_payment_id: paymentId }).then(({ data, error: rpcError }) => {
      setLoading(false);

      if (rpcError) setError(rpcError.message);
      else setReceipt(data);
    });
  }, [paymentId]);



  const handlePrint = () => {
    if (!receipt) return;

    const r = receipt;
    const win = window.open('', '_blank', 'width=720,height=900');

    if (!win) {
      setError('Please allow pop-ups to print the receipt.');
      return;
    }

    const rows = [
      ['Receipt no.', r.receipt_number],
      ['Date paid', new Date(r.paid_at).toLocaleString('en-PH')],
      ['Customer', r.customer_name],
      ['Package', r.package_title],
      ['Booking ref.', String(r.booking_id).slice(0, 8).toUpperCase()],
      ['Travel date', formatDate(r.travel_date)],
      ['Payment method', METHOD_LABELS[r.method] || r.method],
      ['Reference no.', r.reference_number || '—'],
      ['Installment', `${r.installment_number} of ${r.installments_total}`],
      ['Amount paid', formatPeso(r.amount)],
      ['Installments paid', `${r.installments_paid} of ${r.installments_total}`],
      ['Total paid to date', formatPeso(r.total_paid_to_date)],
      ['Remaining balance', formatPeso(r.balance)],
      ['Next due date', r.next_due_date ? formatDate(r.next_due_date) : 'None, fully paid'],
    ];

    win.document.write(`<!doctype html><html><head><title>Receipt ${esc(r.receipt_number)}</title>
      <style>
        body{font-family:Arial,Helvetica,sans-serif;color:#0f2540;padding:32px;max-width:640px;margin:auto}
        h1{font-size:20px;margin:0 0 4px} p.sub{margin:0 0 24px;color:#5b6b80;font-size:13px}
        table{width:100%;border-collapse:collapse} td{padding:9px 0;border-bottom:1px solid #e3e9f0;font-size:14px}
        td:first-child{color:#5b6b80;width:45%} td:last-child{text-align:right;font-weight:600}
        .foot{margin-top:28px;font-size:12px;color:#5b6b80}
      </style></head><body>
      <h1>SkySurfers Travel and Tours</h1>
      <p class="sub">Official payment receipt</p>
      <table>${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table>
      <p class="foot">Thank you for booking with SkySurfers. Keep this receipt for your records.</p>
      <script>window.onload=function(){window.print()}<\/script>
      </body></html>`);

    win.document.close();
  };



  if (!paymentId) return null;



  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-navy-main/50 backdrop-blur-sm">

      <div className="bg-white rounded-2xl max-w-md w-full max-h-[92vh] overflow-y-auto shadow-softLg">

        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-cloud-200">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-sky-primary">Official receipt</p>
            <h2 className="text-lg font-bold text-ink-primary">{receipt?.receipt_number || 'Receipt'}</h2>
          </div>

          <button onClick={onClose} className="p-2 rounded-full text-ink-secondary hover:text-brand-red transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>



        <div className="px-6 py-4">

          {loading && <p className="text-sm text-ink-secondary py-6 text-center">Loading receipt…</p>}

          {error && (
            <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 mb-3">{error}</p>
          )}

          {receipt && (
            <>
              <Row label="Customer" value={receipt.customer_name} />
              <Row label="Package" value={receipt.package_title} />
              <Row label="Travel date" value={formatDate(receipt.travel_date)} />
              <Row label="Date paid" value={new Date(receipt.paid_at).toLocaleString('en-PH')} />
              <Row label="Payment method" value={METHOD_LABELS[receipt.method] || receipt.method} />
              <Row label="Reference no." value={receipt.reference_number || '—'} />
              <Row label="Installment" value={`${receipt.installment_number} of ${receipt.installments_total}`} />
              <Row label="Amount paid" value={formatPeso(receipt.amount)} strong />

              <div className="mt-4 bg-cloud-50 border border-cyan-pale rounded-xl p-4">
                <Row label="Installments paid" value={`${receipt.installments_paid} of ${receipt.installments_total}`} />
                <Row label="Total paid to date" value={formatPeso(receipt.total_paid_to_date)} />
                <Row label="Remaining balance" value={formatPeso(receipt.balance)} strong />
                <Row
                  label="Next due date"
                  value={receipt.next_due_date ? formatDate(receipt.next_due_date) : 'None, fully paid'}
                />
              </div>
            </>
          )}

        </div>



        <div className="px-6 py-4 border-t border-cloud-200 flex justify-end gap-2">
          <Button variant="neutral" onClick={onClose}>Close</Button>
          <Button onClick={handlePrint} disabled={!receipt}>Print / Save as PDF</Button>
        </div>

      </div>

    </div>
  );
}