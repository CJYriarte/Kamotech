import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import QRCode from 'qrcode';
import { UploadCloud, FileText, CheckCircle, Clock } from 'lucide-react';
import { supabase } from '../../services/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';
import Button from '../../components/common/Button';
import { formatPeso, formatDate } from '../../utils/packageHelpers';
import { PAYMENT_ACCOUNTS, DEMO_MODE, DEMO_ACCOUNTS, DEMO_WALLET_BASE_URL } from '../../utils/paymentAccounts';



const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

/* CHANGED: the file ending comes from the checked file type, not from the file name the user typed */
const EXTENSIONS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' };

/* CHANGED: the reference number must be 4 to 50 letters, numbers, spaces, dash, underscore or slash */
const REFERENCE_MIN = 4;
const REFERENCE_MAX = 50;
const REFERENCE_PATTERN = /^[A-Za-z0-9 _\-\/]+$/;

/* CHANGED: show only safe messages to the customer, never the raw database text */
/*
  CHANGED: the demo QR. It holds the link to our own Demo Wallet page.
  The link is made from the address of this website, so it works on any address.
  If the QR cannot be made, the fixed demo picture is shown instead.
*/
function DemoQr({ fallback, label }) {
  const [dataUrl, setDataUrl] = useState('');

  /* CHANGED: use the address from paymentAccounts.js if it is a good http address, if not use this website's address */
  const base = /^https?:\/\/[A-Za-z0-9.\-:]+$/.test(DEMO_WALLET_BASE_URL) ? DEMO_WALLET_BASE_URL : window.location.origin;
  const link = base + '/demo-wallet';

  useEffect(() => {
    let active = true;

    QRCode.toDataURL(link, { width: 300, margin: 2 })
      .then((url) => { if (active) setDataUrl(url); })
      .catch(() => { if (active) setDataUrl(''); });

    return () => { active = false; };
  }, [link]);

  return (
    <div className="mt-3">
      <img src={dataUrl || fallback} alt={'QR code for ' + label} className="w-44 h-44 rounded-lg border border-cloud-200 bg-white" />
    </div>
  );
}

const NAME_MAX = 100;

/* CHANGED: a date as YYYY-MM-DD, some days ago (0 = today). The transfer date must be from the last 60 days. */
function dateText(daysAgo) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);

  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');

  return d.getFullYear() + '-' + month + '-' + day;
}

function friendlyPaymentError(message) {
  const text = String(message || '').toLowerCase();

  if (text.indexOf('sender') !== -1 || text.indexOf('account owner') !== -1 || text.indexOf('transfer date') !== -1) {
    return 'Please check the bank transfer details and try again.';
  }

  if (text.indexOf('already') !== -1) {
    return 'This installment was already paid or is waiting for review.';
  }

  if (text.indexOf('cancel') !== -1) {
    return 'This booking was cancelled, so it cannot be paid.';
  }

  return 'Your payment could not be submitted. Please check the details and try again.';
}

const METHODS = [
  { key: 'e_wallet', label: 'E-wallet', hint: 'GCash and similar' },
  { key: 'bank_transfer', label: 'Bank transfer', hint: 'Online or over-the-counter' },
];

const inputClass =
  'w-full px-3 py-2.5 rounded-lg border border-cloud-200 bg-white text-sm text-ink-primary placeholder-ink-muted focus:outline-none focus:ring-2 focus:ring-sky-primary';



export default function PayInstallmentPage() {
  const { money, isConverted, currency } = useCurrency();
  const { installmentId } = useParams();
  const { user, profile } = useAuth();
  const navigate = useNavigate();

  const [installment, setInstallment] = useState(null);
  const [rejectedReason, setRejectedReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [method, setMethod] = useState('e_wallet');
  const [reference, setReference] = useState('');
  /* CHANGED: name of the sender (bank transfer only) */
  /* CHANGED: the sender name is typed as first name and last name, then saved as one name */
  const [senderFirst, setSenderFirst] = useState('');
  const [senderLast, setSenderLast] = useState('');
  const [transferDate, setTransferDate] = useState('');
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
      .select('*, bookings(id, customer_id, reference_no, travel_date, pax_count, total_amount, booking_status, packages(title, destination))')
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
    /* CHANGED: do nothing if a payment is already being sent (stops a double click) */
    if (submitting) {
      return;
    }

    setError('');

    const cleanReference = reference.trim();

    /* CHANGED: the sender name is required for a bank transfer (the database checks it again) */
    const cleanSender = (senderFirst.trim() + ' ' + senderLast.trim()).trim();

    if (method === 'bank_transfer' && (!senderFirst.trim() || !senderLast.trim() || cleanSender.length > NAME_MAX)) {
      setError('Please enter the first name and the last name of the account owner who sent the money (up to 100 characters).');
      return;
    }

    /* CHANGED: the transfer date must be a real date from the last 60 days, not in the future */
    if (method === 'bank_transfer') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(transferDate) || transferDate > dateText(0) || transferDate < dateText(60)) {
        setError('Please enter the date of the transfer. It cannot be in the future or older than 60 days.');
        return;
      }
    }

    if (!cleanReference) {
      setError('Please enter the reference number from your payment.');
      return;
    }

    /* CHANGED: check the reference number (we do not trust what the user types) */
    if (cleanReference.length < REFERENCE_MIN || cleanReference.length > REFERENCE_MAX || !REFERENCE_PATTERN.test(cleanReference)) {
      setError('The reference number must be 4 to 50 characters. Use letters, numbers, spaces, dash or slash only.');
      return;
    }

    if (!file) {
      setError('Please upload a photo or screenshot of your payment.');
      return;
    }

    setSubmitting(true);

    /* CHANGED: ending from the file type */
    const ext = EXTENSIONS[file.type] || 'jpg';
    const path = `${user.id}/${installmentId}-${Date.now()}.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from('payment-proofs')
      .upload(path, file, { contentType: file.type });

    if (uploadError) {
      setSubmitting(false);
      /* CHANGED: safe message */
      setError('Your proof could not be uploaded. Please try again.');
      return;
    }

    const { error: rpcError } = await supabase.rpc('submit_payment', {
      p_installment_id: installmentId,
      p_method: method,
      p_reference_number: cleanReference,
      p_proof_path: path,
      p_sender_name: method === 'bank_transfer' ? cleanSender : null,
      p_transfer_date: method === 'bank_transfer' ? transferDate : null,
    });

    if (rpcError) {
      await supabase.storage.from('payment-proofs').remove([path]);
      setSubmitting(false);
      /* CHANGED: safe message */
      setError(friendlyPaymentError(rpcError.message));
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

  /* CHANGED: in DEMO mode we show the demo account (with the demo QR) instead of the real ones */
  const accountList = DEMO_MODE ? DEMO_ACCOUNTS : PAYMENT_ACCOUNTS;
  const accounts = accountList.filter((a) => a.method === method && a.accountNumber);



  return (
    <div className="proof-page max-w-4xl mx-auto">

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
              {/* CHANGED: demo warning */}
              {DEMO_MODE && (
                <div className="text-sm text-amber-900 bg-amber-100 border border-amber-300 rounded-lg px-4 py-3">
                  <p className="font-semibold">Demo only. Do not send real money.</p>
                  <p className="text-xs mt-1">The account and QR code below are for the presentation. They are not real.</p>
                </div>
              )}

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
                      aria-pressed={method === m.key} onClick={() => setMethod(m.key)}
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

                        {/* CHANGED (stepS): the QR code (demo QR in demo mode) */}
                        {a.qrImage && DEMO_MODE && (
                          <DemoQr fallback={a.qrImage} label={a.label} />
                        )}

                        {a.qrImage && !DEMO_MODE && (
                          <img src={a.qrImage} alt={`QR code for ${a.label}`} className="w-44 h-44 mt-3 rounded-lg border border-cloud-200 bg-white" />
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>



              {/* CHANGED: steps for a bank transfer, with the booking number to write in the remarks */}
              {method === 'bank_transfer' && (
                <div className="text-sm bg-cloud-50 border border-cyan-pale rounded-lg px-4 py-3">
                  <p className="font-semibold text-ink-primary mb-2">How to pay by bank transfer</p>

                  <ol className="list-decimal pl-5 space-y-1 text-ink-secondary text-xs">
                    <li>Transfer exactly <strong>{formatPeso(installment.amount_due)}</strong> to the account above (online banking, mobile app or over the counter).</li>
                    <li>Write your booking number <strong className="font-mono">#{String(booking?.id || '').slice(0, 8).toUpperCase()}</strong> in the remarks or message field.</li>
                    <li>Keep your receipt or deposit slip. Take a clear photo or screenshot of it.</li>
                    <li>Type the bank reference number below and upload the photo. Our team will check it before it is approved.</li>
                  </ol>

                  <p className="text-xs text-ink-muted mt-2">Bank fees, if any, are paid by you. A wrong amount may be rejected.</p>
                </div>
              )}



              <div>
                <p className="text-sm font-semibold text-ink-primary mb-3">
                  {method === 'bank_transfer' ? '3. Bank transfer payment form' : '3. Add your proof of payment'}
                </p>

                <div className="space-y-4">

                  {/* CHANGED: bank transfer form. The first part shows the details we already have (read only). */}
                  {method === 'bank_transfer' && (
                    <>
                      <p className="text-xs text-ink-muted">The details below are from your booking and your account. Only the details marked with * are typed by you.</p>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="bank-your-full-name" className="text-xs text-ink-muted block mb-1">Your full name</label>
                          <input id="bank-your-full-name" type="text" readOnly value={profile?.full_name || ''} className={inputClass + ' bg-cloud-50'} />
                        </div>

                        <div>
                          <label htmlFor="bank-email-address" className="text-xs text-ink-muted block mb-1">Email address</label>
                          <input id="bank-email-address" type="text" readOnly value={user?.email || ''} className={inputClass + ' bg-cloud-50'} />
                        </div>

                        <div>
                          <label htmlFor="bank-phone-number" className="text-xs text-ink-muted block mb-1">Phone number</label>
                          <input id="bank-phone-number" type="text" readOnly value={profile?.contact_number || ''} className={inputClass + ' bg-cloud-50'} />
                        </div>

                        <div>
                          <label htmlFor="bank-booking-reference-number" className="text-xs text-ink-muted block mb-1">Booking reference number</label>
                          <input id="bank-booking-reference-number" type="text" readOnly value={booking?.reference_no || ''} className={inputClass + ' bg-cloud-50 font-mono'} />
                        </div>

                        <div>
                          <label htmlFor="bank-destination" className="text-xs text-ink-muted block mb-1">Destination</label>
                          <input id="bank-destination" type="text" readOnly value={pkg?.destination || ''} className={inputClass + ' bg-cloud-50'} />
                        </div>

                        <div>
                          <label htmlFor="bank-travel-date" className="text-xs text-ink-muted block mb-1">Travel date</label>
                          <input id="bank-travel-date" type="text" readOnly value={formatDate(booking?.travel_date)} className={inputClass + ' bg-cloud-50'} />
                        </div>

                        <div>
                          <label htmlFor="bank-payment-amount-php" className="text-xs text-ink-muted block mb-1">Payment amount (PHP)</label>
                          <input id="bank-payment-amount-php" type="text" readOnly value={formatPeso(installment.amount_due)} className={inputClass + ' bg-cloud-50'} />
                        </div>

                        <div>
                          <label htmlFor="bank-payment-method" className="text-xs text-ink-muted block mb-1">Payment method</label>
                          <input id="bank-payment-method" type="text" readOnly value="Bank transfer" className={inputClass + ' bg-cloud-50'} />
                        </div>
                      </div>

                      <div>
                        <label className="text-xs text-ink-muted block mb-1">Name of the account owner who sent the money *</label>

                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <input type="text" aria-label="Sender first name" value={senderFirst} maxLength={50} onChange={(e) => setSenderFirst(e.target.value)} placeholder="First name" className={inputClass} />
                          </div>

                          <div>
                            <input type="text" aria-label="Sender last name" value={senderLast} maxLength={50} onChange={(e) => setSenderLast(e.target.value)} placeholder="Last name" className={inputClass} />
                          </div>
                        </div>

                        <p className="text-xs text-ink-muted mt-1">As shown in your bank account.</p>
                      </div>

                      <div>
                        <label htmlFor="bank-date-of-the-transfer" className="text-xs text-ink-muted block mb-1">Date of the transfer *</label>
                        <input id="bank-date-of-the-transfer" type="date" value={transferDate} min={dateText(60)} max={dateText(0)} onChange={(e) => setTransferDate(e.target.value)} className={inputClass} />
                        <p className="text-xs text-ink-muted mt-1">Not in the future and not older than 60 days.</p>
                      </div>
                    </>
                  )}

                  <div>
                    <label htmlFor="payment-reference" className="text-xs text-ink-muted block mb-1">{method === 'bank_transfer' ? 'Bank reference or deposit slip number *' : 'Reference number *'}</label>
                    <input
                      type="text"
                      id="payment-reference" value={reference}
                      onChange={(e) => setReference(e.target.value)}
                      placeholder="The reference / transaction number from your receipt"
                      maxLength={REFERENCE_MAX}
                      className={inputClass}
                    />
                    {/* CHANGED (stepS): where to find the number */}
                    <p className="text-xs text-ink-muted mt-1">{method === 'bank_transfer' ? 'You can find this on your bank receipt, in your online banking history, or on the deposit slip.' : 'You can find this in the transaction details of your GCash or bank app.'}</p>
                  </div>

                  <div>
                    <label className="text-xs text-ink-muted block mb-1">{method === 'bank_transfer' ? 'Photo of the bank receipt or deposit slip *' : 'Photo or screenshot of the payment *'}</label>

                    <label className="proof-picker relative flex flex-col items-center justify-center gap-2 border-2 border-dashed border-cloud-200 hover:border-sky-primary rounded-xl p-6 cursor-pointer transition-colors text-center">
                      {preview ? (
                        <img src={preview} alt="Proof preview" className="max-h-48 rounded-lg" />
                      ) : file ? (
                        <FileText className="w-8 h-8 text-sky-primary" />
                      ) : (
                        <UploadCloud className="w-8 h-8 text-ink-muted" />
                      )}

                      <span className="text-sm text-ink-secondary">
                        {file ? file.name : 'Choose a JPG, PNG, WEBP or PDF up to 5 MB'}
                      </span>

                      <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" aria-label="Choose payment proof" onChange={handleFile} className="sr-only" />
                    </label>
                  </div>

                </div>
              </div>



              {error && (
                <p role="alert" className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">{error}</p>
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