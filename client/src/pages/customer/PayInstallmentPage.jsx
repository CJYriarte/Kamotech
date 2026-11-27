import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { UploadCloud, FileText, CheckCircle, Clock } from 'lucide-react';
import { supabase } from '../../services/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';
import Button from '../../components/common/Button';
import { formatPeso, formatDate } from '../../utils/packageHelpers';
import { PAYMENT_ACCOUNTS } from '../../utils/paymentAccounts';



const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

const METHODS = [
  { key: 'e_wallet', label: 'E-wallet', hint: 'GCash and similar' },
  { key: 'bank_transfer', label: 'Bank transfer', hint: 'Online or over-the-counter' },
];

const inputClass =
  'w-full px-3 py-2.5 rounded-lg border border-cloud-200 bg-white text-sm text-ink-primary placeholder-ink-muted focus:outline-none focus:ring-2 focus:ring-sky-primary';



export default function PayInstallmentPage() {
  const { money, isConverted, currency } = useCurrency();
  const { installmentId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [installment, setInstallment] = useState(null);
  const [rejectedReason, setRejectedReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [method, setMethod] = useState('e_wallet');
  const [reference, setReference] = useState('');
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');



  useEffect(() => { loadInstallment(); }, [installmentId]);

  // Clean up the image preview link
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);



  const loadInstallment = async () => {
    setLoading(true);

    const { data, error: loadError } = await supabase
      .from('payment_installments')
      .select('*, bookings(id, customer_id, travel_date, pax_count, total_amount, booking_status, packages(title, destination))')
      .eq('id', installmentId)
      .maybeSingle();

    if (loadError || !data) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    setInstallment(data);

    const { data: rejected } = await supabase
      .from('payments')
      .select('rejection_reason')
      .eq('installment_id', installmentId)
      .eq('status', 'rejected')
      .order('created_at', { ascending: false })
      .limit(1);

    setRejectedReason(rejected?.[0]?.rejection_reason || '');
    setLoading(false);
  };



  const handleFile = (e) => {
    const picked = e.target.files?.[0];
    setError('');

    if (!picked) return;

    if (!ALLOWED_TYPES.includes(picked.type)) {
      setError('Please upload a JPG, PNG, WEBP image or a PDF.');
      return;
    }

    if (picked.size > MAX_BYTES) {
      setError('That file is larger than 5 MB. Please upload a smaller one.');
      return;
    }

    setFile(picked);
    setPreview(picked.type.startsWith('image/') ? URL.createObjectURL(picked) : '');
  };



  const handleSubmit = async () => {
    setError('');

    if (!reference.trim()) {
      setError('Please enter the reference number from your payment.');
      return;
    }

    if (!file) {
      setError('Please upload a photo or screenshot of your payment.');
      return;
    }

    setSubmitting(true);

    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
    const path = `${user.id}/${installmentId}-${Date.now()}.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from('payment-proofs')
      .upload(path, file, { contentType: file.type });

    if (uploadError) {
      setSubmitting(false);
      setError(`Upload failed: ${uploadError.message}`);
      return;
    }

    const { error: rpcError } = await supabase.rpc('submit_payment', {
      p_installment_id: installmentId,
      p_method: method,
      p_reference_number: reference.trim(),
      p_proof_path: path,
    });

    if (rpcError) {
      await supabase.storage.from('payment-proofs').remove([path]);
      setSubmitting(false);
      setError(rpcError.message);
      return;
    }

    setSubmitting(false);
    setDone(true);
  };



  if (loading) {
    return <div className="max-w-4xl mx-auto py-20 text-center text-sm text-ink-secondary">Loading payment…</div>;
  }

  if (notFound || !installment) {
    return (
      <div className="max-w-4xl mx-auto py-20 text-center">
        <h1 className="text-2xl font-bold text-navy-main mb-2">Payment not found</h1>
        <Link to="/dashboard" className="text-sky-primary font-semibold hover:underline">← Back to my bookings</Link>
      </div>
    );
  }



  const booking = installment.bookings;
  const pkg = booking?.packages;

  const canPay =
    ['pending', 'rejected', 'overdue'].includes(installment.status) && booking?.booking_status !== 'cancelled';

  const accounts = PAYMENT_ACCOUNTS.filter((a) => a.method === method && a.accountNumber);



  return (
    <div className="max-w-4xl mx-auto">

      <nav className="text-sm text-ink-secondary mb-4">
        <Link to="/dashboard" className="hover:text-sky-primary">My bookings</Link>
        <span className="mx-2 text-ink-muted">/</span>
        <span className="text-ink-muted">Pay installment</span>
      </nav>

      <h1 className="text-2xl font-bold text-ink-primary mb-6">Pay installment #{installment.installment_number}</h1>



      <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-6 items-start">

        {/* ---------- Left: form ---------- */}
        <div className="bg-white border border-cloud-200 rounded-2xl p-6 space-y-6">

          {done ? (
            <div className="text-center py-8">
              <CheckCircle className="w-12 h-12 text-emerald-500 mx-auto mb-3" />
              <h2 className="text-lg font-bold text-ink-primary mb-1">Payment submitted</h2>
              <p className="text-sm text-ink-secondary mb-6">
                Our team will check your proof of payment. You'll get a notification and your receipt once it is approved.
              </p>
              <Button onClick={() => navigate('/dashboard')}>Back to my bookings</Button>
            </div>

          ) : installment.status === 'submitted' ? (
            <div className="text-center py-8">
              <Clock className="w-12 h-12 text-sky-primary mx-auto mb-3" />
              <h2 className="text-lg font-bold text-ink-primary mb-1">Waiting for review</h2>
              <p className="text-sm text-ink-secondary mb-6">You already sent proof for this installment. We'll notify you after we check it.</p>
              <Button onClick={() => navigate('/dashboard')}>Back to my bookings</Button>
            </div>

          ) : installment.status === 'verified' ? (
            <div className="text-center py-8">
              <CheckCircle className="w-12 h-12 text-emerald-500 mx-auto mb-3" />
              <h2 className="text-lg font-bold text-ink-primary mb-1">Already paid</h2>
              <p className="text-sm text-ink-secondary mb-6">This installment was paid and verified. Your receipt is on My Bookings.</p>
              <Button onClick={() => navigate('/dashboard')}>Back to my bookings</Button>
            </div>

          ) : !canPay ? (
            <div className="text-center py-8">
              <h2 className="text-lg font-bold text-ink-primary mb-1">This installment can’t be paid</h2>
              <p className="text-sm text-ink-secondary mb-6">The booking may have been cancelled.</p>
              <Button onClick={() => navigate('/dashboard')}>Back to my bookings</Button>
            </div>

          ) : (
            <>
              {installment.status === 'rejected' && rejectedReason && (
                <div className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-4 py-3">
                  <p className="font-semibold">Your last payment was rejected</p>
                  <p className="text-xs mt-1">Reason: {rejectedReason}. Please send a new proof below.</p>
                </div>
              )}

              {installment.status === 'overdue' && (
                <div className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-4 py-3">
                  This installment is past its due date. Please pay as soon as you can.
                </div>
              )}



              <div>
                <p className="text-sm font-semibold text-ink-primary mb-3">1. Choose how you paid</p>

                <div className="grid grid-cols-2 gap-3">
                  {METHODS.map((m) => (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => setMethod(m.key)}
                      className={`text-left rounded-xl border p-4 transition-colors ${
                        method === m.key
                          ? 'border-sky-primary bg-sky-primary/10'
                          : 'border-cloud-200 hover:border-ink-muted'
                      }`}
                    >
                      <span className="block text-sm font-semibold text-ink-primary">{m.label}</span>
                      <span className="block text-xs text-ink-muted">{m.hint}</span>
                    </button>
                  ))}
                </div>
              </div>



              <div>
                <p className="text-sm font-semibold text-ink-primary mb-3">2. Send {formatPeso(installment.amount_due)} to</p>

                {accounts.length === 0 ? (
                  <p className="text-sm text-ink-secondary bg-cloud-50 border border-cyan-pale rounded-lg px-4 py-3">
                    Please contact SkySurfers for the {method === 'e_wallet' ? 'e-wallet' : 'bank'} account details,
                    then come back and upload your proof.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {accounts.map((a) => (
                      <div key={a.label} className="bg-cloud-50 border border-cyan-pale rounded-lg px-4 py-3 text-sm">
                        <p className="font-semibold text-ink-primary">{a.label}{a.bankName ? ` · ${a.bankName}` : ''}</p>
                        <p className="text-ink-secondary">{a.accountName}</p>
                        <p className="font-mono text-ink-primary">{a.accountNumber}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>



              <div>
                <p className="text-sm font-semibold text-ink-primary mb-3">3. Add your proof of payment</p>

                <div className="space-y-4">

                  <div>
                    <label className="text-xs text-ink-muted block mb-1">Reference number *</label>
                    <input
                      type="text"
                      value={reference}
                      onChange={(e) => setReference(e.target.value)}
                      placeholder="The reference / transaction number from your receipt"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className="text-xs text-ink-muted block mb-1">Photo or screenshot of the payment *</label>

                    <label className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-cloud-200 hover:border-sky-primary rounded-xl p-6 cursor-pointer transition-colors text-center">
                      {preview ? (
                        <img src={preview} alt="Proof preview" className="max-h-48 rounded-lg" />
                      ) : file ? (
                        <FileText className="w-8 h-8 text-sky-primary" />
                      ) : (
                        <UploadCloud className="w-8 h-8 text-ink-muted" />
                      )}

                      <span className="text-sm text-ink-secondary">
                        {file ? file.name : 'Click to choose a file (JPG, PNG, WEBP or PDF, up to 5 MB)'}
                      </span>

                      <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={handleFile} className="hidden" />
                    </label>
                  </div>

                </div>
              </div>



              {error && (
                <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">{error}</p>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-cloud-200">
                <Button variant="neutral" onClick={() => navigate('/dashboard')}>Back</Button>
                <Button onClick={handleSubmit} loading={submitting}>Submit payment</Button>
              </div>
            </>
          )}

        </div>



        {/* ---------- Right: summary ---------- */}
        <aside className="bg-white border border-cloud-200 rounded-2xl p-5 lg:sticky lg:top-32 space-y-3 text-sm">

          <p className="text-xs font-bold uppercase tracking-wider text-sky-primary">Booking summary</p>

          <div>
            <p className="font-semibold text-ink-primary">{pkg?.title}</p>
            <p className="text-xs text-ink-muted">{pkg?.destination}</p>
          </div>

          <div className="flex justify-between text-ink-secondary">
            <span>Travel date</span>
            <span>{formatDate(booking?.travel_date)}</span>
          </div>

          <div className="flex justify-between text-ink-secondary">
            <span>Travelers</span>
            <span>{booking?.pax_count}</span>
          </div>

          <div className="flex justify-between text-ink-secondary">
            <span>Booking total</span>
            <span>{formatPeso(booking?.total_amount)}</span>
          </div>

          <div className="flex justify-between text-ink-secondary">
            <span>Due date</span>
            <span>{formatDate(installment.due_date)}</span>
          </div>

          <div className="flex justify-between pt-3 border-t border-cloud-200">
            <span className="font-bold text-ink-primary">Amount to pay</span>
            <span className="text-xl font-black text-ink-primary">{formatPeso(installment.amount_due)}</span>
          </div>

          {isConverted && (
            <p className="text-xs text-ink-muted">
              About {money(installment.amount_due)} {currency} for reference. Please pay the exact amount in PHP.
            </p>
          )}

        </aside>

      </div>

    </div>
  );
}