import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Minus, Plus, Check, MapPin, Clock, CheckCircle } from 'lucide-react';
import { PROMOTIONS_ENABLED } from '../../utils/features';
import { supabase } from '../../services/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';
import Button from '../../components/common/Button';
/* CHANGED (stepR): used for the inquiry when the travel date is less than 30 days away */
import AskQuestionModal from '../../components/customer/AskQuestionModal';
import TravelerForm, { normalizeTravelers, travelersComplete } from '../../components/customer/TravelerForm';
import { firstTravelerProblem, isInternationalPackage } from '../../utils/travelerDocs';
/* CHANGED (stepR): rules for the 30 day payment deadline */
import { getDaysLeft, canUseInstallments, getDueDates, friendlyBookingError } from '../../utils/installmentPlan';
import {
  formatPeso,
  formatDate,
  localToday,
  getImages,
  calcDiscount,
  promoLabel,
  fetchPackagePromotions,
} from '../../utils/packageHelpers';



const inputClass =
  'w-full px-3 py-2.5 rounded-lg border border-cloud-200 bg-white text-sm text-ink-primary placeholder-ink-muted focus:outline-none focus:ring-2 focus:ring-sky-primary';



/* CHANGED (stepL): the longest special request we accept (same limit in the box and in the check) */
const MAX_SPECIAL_REQUEST_LENGTH = 500;



// One numbered card of the checkout form
function Section({ id, number, title, done, error, children }) {
  return (
    <section id={id} className={`bg-white border rounded-2xl p-5 sm:p-6 scroll-mt-28 ${error ? 'border-rose-300' : 'border-cloud-200'}`}>

      <div className="flex items-center gap-3 mb-4">
        <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${done ? 'bg-emerald-500 text-white' : 'bg-sky-primary text-white'}`}>
          {done ? <Check className="w-4 h-4" /> : number}
        </span>

        <h2 className="text-lg font-bold text-navy-main">{title}</h2>
      </div>

      {children}

      {error && <p role="alert" className="mt-4 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">{error}</p>}

    </section>
  );
}



/*
  CHANGED (SQL 30): the price of one traveler.
  A departure date can have its own price. If it has none, the package price is used.
  The database uses the same rule when it creates the booking.
*/
function priceFor(pkg, departure) {
  if (departure && departure.price_per_pax !== null && departure.price_per_pax !== undefined) {
    return Number(departure.price_per_pax);
  }

  return Number(pkg.price_per_pax);
}



export default function CheckoutPage() {
  const { packageId } = useParams();
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { money, currency, isConverted } = useCurrency();

  const [pkg, setPkg] = useState(null);
  const [departures, setDepartures] = useState([]);
  const [promos, setPromos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [departureId, setDepartureId] = useState(search.get('departure') || '');
  const [travelDate, setTravelDate] = useState(search.get('date') || '');
  const [pax, setPax] = useState(Math.max(1, Number(search.get('pax')) || 1));
  const [travelers, setTravelers] = useState([]);
  const [installments, setInstallments] = useState(1);
  const [promoId, setPromoId] = useState('');
  const [specialRequests, setSpecialRequests] = useState('');

  /* CHANGED (stepL): the customer must agree to the Privacy Policy and the ID / passport collection */
  const [idConsent, setIdConsent] = useState(false);

  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  /* CHANGED (stepR): shows the inquiry window */
  const [showAsk, setShowAsk] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [booked, setBooked] = useState(null);



  useEffect(() => { loadAll(); window.scrollTo(0, 0); }, [packageId]);



  const loadAll = async () => {
    setLoading(true);

    const { data: pkgRow } = await supabase.from('packages').select('*').eq('id', packageId).maybeSingle();

    if (!pkgRow || pkgRow.status !== 'published' || !pkgRow.is_active) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    const [{ data: deps }, promoRows] = await Promise.all([
      supabase
        .from('package_departures')
        .select('*')
        .eq('package_id', packageId)
        .gte('departure_date', localToday())
        .order('departure_date', { ascending: true }),
      fetchPackagePromotions(packageId),
    ]);

    setPkg(pkgRow);
    setDepartures(deps || []);
    setPromos(promoRows);

    setTravelers(normalizeTravelers([], Math.max(1, Number(search.get('pax')) || 1), profile?.full_name || ''));

    // Pre-select the promotion that saves the most
    if (promoRows.length > 0) {
      const base = Number(pkgRow.price_per_pax) * Math.max(1, Number(search.get('pax')) || 1);
      const best = promoRows.reduce((a, b) => (calcDiscount(b, base) > calcDiscount(a, base) ? b : a));
      setPromoId(best.id);
    }

    setLoading(false);
  };



  // ---------- Numbers ----------

  const hasDepartures = departures.length > 0;
  const departure = departures.find((d) => d.id === departureId) || null;
  // Lalabas ba ng bansa? (itinakda ng admin sa package: travel_scope)
  const isInternational = isInternationalPackage(pkg);

  const maxPax = pkg
    ? Math.max(1, Math.min(20, departure ? departure.slots_remaining : pkg.slots_remaining ?? 20))
    : 1;

  const unitPrice = pkg ? priceFor(pkg, departure) : 0;
  const subtotal = unitPrice * pax;
  const selectedPromo = promos.find((p) => p.id === promoId) || null;
  const discount = selectedPromo ? calcDiscount(selectedPromo, subtotal) : 0;
  const total = subtotal - discount;

  const tripDone = hasDepartures ? Boolean(departure) : Boolean(travelDate);
  // Petsa ng biyahe (para sa edad ng bawat biyahero)
  const tripDate = departure ? departure.departure_date : travelDate;
  const travelersDone = travelersComplete(travelers, { isInternational, travelDate: tripDate });

  /* CHANGED (stepR): days left before the payment deadline (travel date minus 30 days) */
  const daysLeft = tripDate ? getDaysLeft(tripDate) : null;
  const tooClose = daysLeft !== null && daysLeft < 0;
  const dueDates = tripDate ? getDueDates(tripDate, Number(installments)) : [];

  /* CHANGED (stepR): if the chosen number of installments does not fit the new date, go back to full payment */
  useEffect(() => {
    if (daysLeft !== null && !canUseInstallments(daysLeft, Number(installments))) {
      setInstallments(1);
    }
  }, [daysLeft, installments]);



  // ---------- Changing things ----------

  const changePax = (next) => {
    const clamped = Math.max(1, Math.min(maxPax, next));
    setPax(clamped);
    setTravelers((prev) => normalizeTravelers(prev, clamped));
  };



  const changeDeparture = (id) => {
    setDepartureId(id);
    setErrors((e) => ({ ...e, trip: '' }));

    const d = departures.find((x) => x.id === id);

    if (d && pax > d.slots_remaining) changePax(Math.max(1, d.slots_remaining));
  };



  const goToSection = (id) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };



  // ---------- Confirm ----------

  const handleConfirm = async () => {
    /* CHANGED (stepL): do nothing if the booking is already being sent (stops a double click) */
    if (submitting) {
      return;
    }

    setSubmitError('');

    const next = {};

    if (hasDepartures && !departureId) next.trip = 'Please choose a departure date.';
    if (!hasDepartures && !travelDate) next.trip = 'Please select a travel date.';

    if (!travelersDone) {
      next.travelers = firstTravelerProblem(travelers, isInternational, tripDate);
    }

    /* CHANGED (stepL): the special request must not be too long */
    if (specialRequests.trim().length > MAX_SPECIAL_REQUEST_LENGTH) {
      next.requests = 'Special requests must be ' + MAX_SPECIAL_REQUEST_LENGTH + ' characters or less.';
    }

    /* CHANGED (stepL): the consent box must be ticked */
    if (!idConsent) {
      next.consent = 'Please tick the box to agree before you confirm your booking.';
    }

    /* CHANGED (stepR): the travel date must be at least 30 days away, and the installments must fit */
    if (!next.trip && tripDate) {
      if (tooClose) {
        next.trip = 'This travel date is less than 30 days away. Please send us an inquiry so our staff can help you.';
      } else if (!canUseInstallments(daysLeft, Number(installments))) {
        next.trip = 'There is not enough time left for that many installments. Please choose fewer installments.';
      }
    }

    setErrors(next);

    if (next.trip) { goToSection('section-trip'); return; }
    if (next.travelers) { goToSection('section-travelers'); return; }
    if (next.requests) { goToSection('section-requests'); return; }
    if (next.consent) { goToSection('section-consent'); return; }

    setSubmitting(true);

    const { data, error } = await supabase.rpc('create_booking', {
      p_package_id: pkg.id,
      p_pax_count: pax,
      p_travel_date: departure ? departure.departure_date : travelDate,
      p_installment_count: Number(installments),
      p_departure_id: departure ? departure.id : null,
      p_travelers: travelers,
      p_special_requests: specialRequests.trim() || null,
      p_promotion_id: promoId || null,
    });

    if (error) {
      setSubmitting(false);
      /* CHANGED (stepR): show only safe messages, not the raw database text */
      setSubmitError(friendlyBookingError(error.message));
      return;
    }

    // Find the first installment so the customer can pay right away
    const { data: firstInstallment } = await supabase
      .from('payment_installments')
      .select('id, amount_due, due_date')
      .eq('booking_id', data)
      .order('installment_number', { ascending: true })
      .limit(1)
      .maybeSingle();

    setSubmitting(false);

    setBooked({
      id: data,
      firstInstallment,
      date: departure ? departure.departure_date : travelDate,
      total,
    });

    window.scrollTo(0, 0);
  };



  // ---------- Screens ----------

  if (loading) {
    return <div className="max-w-5xl mx-auto py-20 text-center text-sm text-ink-secondary">Loading checkout…</div>;
  }

  if (notFound || !pkg) {
    return (
      <div className="max-w-5xl mx-auto py-20 text-center">
        <h1 className="text-2xl font-bold text-navy-main mb-2">This package isn't available</h1>
        <p className="text-sm text-ink-secondary mb-4">It may have been removed or is no longer open for booking.</p>
        <Link to="/packages" className="text-sky-primary font-semibold hover:underline">Browse packages</Link>
      </div>
    );
  }



  if (booked) {
    return (
      <div className="max-w-xl mx-auto py-10">
        <div className="bg-white border border-cloud-200 rounded-2xl shadow-soft p-8 text-center">

          <CheckCircle className="w-14 h-14 text-emerald-500 mx-auto mb-3" />

          <h1 className="text-2xl font-bold text-navy-main mb-1">Booking received</h1>
          <p className="text-sm text-ink-secondary mb-5">Your booking is pending until your payment is checked by our team.</p>

          <div className="text-left bg-cloud-50 border border-cyan-pale rounded-xl p-4 space-y-2 text-sm mb-6">
            <div className="flex justify-between gap-4"><span className="text-ink-muted">Booking no.</span><span className="font-mono font-semibold text-ink-primary">#{String(booked.id).slice(0, 8).toUpperCase()}</span></div>
            <div className="flex justify-between gap-4"><span className="text-ink-muted">Package</span><span className="text-right font-semibold text-ink-primary">{pkg.title}</span></div>
            <div className="flex justify-between gap-4"><span className="text-ink-muted">Travel date</span><span className="font-semibold text-ink-primary">{formatDate(booked.date)}</span></div>
            <div className="flex justify-between gap-4"><span className="text-ink-muted">Total</span><span className="font-semibold text-ink-primary">{formatPeso(booked.total)}</span></div>

            {booked.firstInstallment && (
              <div className="flex justify-between gap-4 pt-2 border-t border-cyan-pale">
                <span className="text-ink-muted">First payment</span>
                <span className="font-semibold text-ink-primary">{formatPeso(booked.firstInstallment.amount_due)} · due {formatDate(booked.firstInstallment.due_date)}</span>
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            {booked.firstInstallment && (
              <Button size="lg" className="flex-1" onClick={() => navigate(`/pay/${booked.firstInstallment.id}`)}>Pay now</Button>
            )}

            <Button size="lg" variant="secondary" className="flex-1" onClick={() => navigate('/dashboard')}>Go to My Bookings</Button>
          </div>

        </div>
      </div>
    );
  }



  const cover = getImages(pkg)[0];



  return (
    <div className="checkout-page max-w-6xl mx-auto pb-28 lg:pb-8">

      <AskQuestionModal open={showAsk} onClose={() => setShowAsk(false)} />

      <nav className="text-sm text-ink-secondary mb-4">
        <Link to="/packages" className="hover:text-sky-primary">Packages</Link>
        <span className="mx-2 text-ink-muted">/</span>
        <Link to={`/packages/${pkg.id}`} className="hover:text-sky-primary">{pkg.title}</Link>
        <span className="mx-2 text-ink-muted">/</span>
        <span className="text-ink-muted">Checkout</span>
      </nav>

      <h1 className="text-2xl font-bold text-navy-main mb-6">Complete your booking</h1>



      <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-6 items-start">

        {/* ---------- Left: the form ---------- */}
        <div className="space-y-5">

          <Section id="section-trip" number={1} title="Trip details" done={tripDone} error={errors.trip}>

            <div className="space-y-5">

              <div>
                <label className="text-xs font-semibold text-ink-secondary block mb-2">
                  {hasDepartures ? 'Departure date *' : 'Travel date *'}
                </label>

                {hasDepartures ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {departures.map((d) => {
                      const full = d.slots_remaining <= 0;
                      const active = d.id === departureId;

                      return (
                        <button
                          key={d.id}
                          type="button"
                          aria-pressed={active} disabled={full}
                          onClick={() => changeDeparture(d.id)}
                          className={`text-left px-4 py-3 rounded-xl border text-sm transition-colors ${
                            full
                              ? 'bg-cloud-100 text-ink-muted border-cloud-200 cursor-not-allowed'
                              : active
                              ? 'border-sky-primary bg-sky-primary/10 text-navy-main'
                              : 'border-cloud-200 bg-white text-ink-secondary hover:border-sky-primary'
                          }`}
                        >
                          <span className="font-semibold block">{formatDate(d.departure_date)}</span>
                          <span className="text-xs block">{full ? 'Sold out' : `${d.slots_remaining} slot${d.slots_remaining === 1 ? '' : 's'} left`}</span>
                          {/* CHANGED: the price of this date */}
                          <span className="text-xs font-semibold text-ink-primary block mt-0.5">{money(priceFor(pkg, d))} per person</span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <input
                    aria-label="Travel date" type="date"
                    min={localToday()}
                    value={travelDate}
                    onChange={(e) => { setTravelDate(e.target.value); setErrors((er) => ({ ...er, trip: '' })); }}
                    className={`${inputClass} sm:max-w-xs`}
                  />
                )}
              </div>

              <div>
                <label className="text-xs font-semibold text-ink-secondary block mb-2">Number of travelers</label>

                <div className="inline-flex items-center border border-cloud-200 rounded-lg overflow-hidden">
                  <button type="button" onClick={() => changePax(pax - 1)} aria-label="Remove one traveler" disabled={pax <= 1} className="px-3 py-2.5 text-ink-secondary hover:bg-cloud-100 disabled:opacity-40">
                    <Minus className="w-4 h-4" />
                  </button>

                  <span className="px-6 text-sm font-bold text-navy-main">{pax}</span>

                  <button type="button" onClick={() => changePax(pax + 1)} aria-label="Add one traveler" disabled={pax >= maxPax} className="px-3 py-2.5 text-ink-secondary hover:bg-cloud-100 disabled:opacity-40">
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <p className="text-xs text-ink-muted mt-1.5">Up to {maxPax} traveler{maxPax === 1 ? '' : 's'} for this booking.</p>
              </div>

            </div>

          </Section>



          <Section id="section-travelers" number={2} title="Traveler information" done={travelersDone} error={errors.travelers}>
            <TravelerForm
              travelers={travelers}
              isInternational={isInternational}
              travelDate={tripDate}
              onChange={(list) => { setTravelers(list); setErrors((er) => ({ ...er, travelers: '' })); }}
            />
          </Section>



          <Section id="section-payment" number={3} title="Payment plan" done>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-5">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  disabled={daysLeft !== null && !canUseInstallments(daysLeft, n)}
                  aria-pressed={installments === n} onClick={() => setInstallments(n)}
                  className={`text-left px-4 py-3 rounded-xl border text-sm transition-colors ${
                    installments === n ? 'border-sky-primary bg-sky-primary/10' : 'border-cloud-200 bg-white hover:border-sky-primary'
                  } disabled:opacity-50 disabled:cursor-not-allowed`}
                >
                  <span className="font-semibold block text-ink-primary">{n === 1 ? 'Pay in full' : `${n} installments`}</span>
                  <span className="text-xs text-ink-muted">
                    {daysLeft !== null && !canUseInstallments(daysLeft, n)
                      ? 'Not available for this travel date'
                      : n === 1 ? money(total) : `About ${money(total / n)} each`}
                  </span>
                </button>
              ))}
            </div>

            {/* CHANGED (stepR): the payment deadline rule, the due dates, and the inquiry link */}
            <p className="text-xs text-ink-muted mb-3">
              Your full payment must be complete 30 days before the travel date.
            </p>

            {tooClose && (
              <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 mb-3">
                This travel date is less than 30 days away, so it cannot be booked online.
                Please send us an inquiry and our staff will help you.
                <div className="mt-2">
                  <Button size="sm" onClick={() => setShowAsk(true)}>Send an inquiry</Button>
                </div>
              </div>
            )}

            {!tooClose && dueDates.length > 0 && (
              <ul className="text-xs text-ink-secondary bg-cloud-50 border border-cyan-pale rounded-lg px-3 py-2 mb-4 space-y-1">
                {dueDates.map((d, index) => (
                  <li key={d + index}>Payment {index + 1} is due on {formatDate(d)}</li>
                ))}
              </ul>
            )}

            {PROMOTIONS_ENABLED && (
              <>
            <label className="text-xs font-semibold text-ink-secondary block mb-1">Promotion</label>

            <select value={promoId} onChange={(e) => setPromoId(e.target.value)} className={inputClass}>
              <option value="">No promotion</option>
              {promos.map((p) => <option key={p.id} value={p.id}>{promoLabel(p)}</option>)}
            </select>

            {promos.length === 0 && <p className="text-xs text-ink-muted mt-1.5">No promotions are available for this package right now.</p>}
              </>
            )}

          </Section>



          {/* CHANGED (stepL): shows an error and has a maximum length */}
          <Section id="section-requests" number={4} title="Special requests" done error={errors.requests}>
            <textarea
              rows={4}
              maxLength={MAX_SPECIAL_REQUEST_LENGTH}
              aria-label="Special requests" value={specialRequests}
              onChange={(e) => { setSpecialRequests(e.target.value); setErrors((er) => ({ ...er, requests: '' })); }}
              placeholder="Dietary needs, mobility assistance, celebrations… (optional)"
              className={inputClass}
            />
          </Section>



          {/* CHANGED (stepL): NEW section. Consent for the Privacy Policy and for the ID / passport details */}
          <Section id="section-consent" number={5} title="Privacy and ID consent" done={idConsent} error={errors.consent}>

            <label className="flex items-start gap-2 text-sm text-ink-primary cursor-pointer">
              <input
                type="checkbox"
                checked={idConsent}
                onChange={(e) => { setIdConsent(e.target.checked); setErrors((er) => ({ ...er, consent: '' })); }}
                className="mt-1"
              />

              <span>
                I agree that SkySurfers may collect and keep the names and the government ID or passport
                details of all travelers in this booking, only to make and manage this booking, as written in
                the{' '}
                <Link to="/privacy" target="_blank" className="text-sky-primary font-medium hover:underline">
                  Privacy Policy
                </Link>
                . I have the permission of each traveler (or of the parent or guardian of a traveler under 18).
              </span>
            </label>

          </Section>

        </div>



        {/* ---------- Right: summary ---------- */}
        <aside className="lg:sticky lg:top-28 bg-white border border-cloud-200 rounded-2xl overflow-hidden shadow-soft">

          <div className="aspect-[16/9] bg-cloud-100">
            {cover ? (
              <img src={cover} alt={pkg.title} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-sky-primary/25 via-cloud-100 to-cyan-pale" />
            )}
          </div>

          <div className="p-5 space-y-3 text-sm">

            <div>
              <h2 className="font-bold text-ink-primary leading-snug">{pkg.title}</h2>
              <p className="flex items-center gap-1 text-xs text-ink-muted mt-1"><MapPin className="w-3.5 h-3.5" /> {pkg.destination}</p>
              {pkg.duration_days && <p className="flex items-center gap-1 text-xs text-ink-muted mt-0.5"><Clock className="w-3.5 h-3.5" /> {pkg.duration_days} days</p>}
            </div>

            <div className="flex justify-between text-ink-secondary pt-3 border-t border-cloud-200">
              <span>Travel date</span>
              <span className="font-semibold text-ink-primary">{tripDone ? formatDate(departure ? departure.departure_date : travelDate) : 'Not chosen'}</span>
            </div>

            <div className="flex justify-between text-ink-secondary">
              <span>{money(unitPrice)} × {pax}</span>
              <span>{money(subtotal)}</span>
            </div>

            {discount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Promotion discount</span>
                <span>− {money(discount)}</span>
              </div>
            )}

            <div className="flex justify-between items-end pt-3 border-t border-cloud-200">
              <span className="font-bold text-ink-primary">Total</span>
              <span className="text-2xl font-black text-ink-primary">{money(total)}</span>
            </div>

            {isConverted && (
              <p className="text-xs text-ink-muted bg-cloud-50 border border-cyan-pale rounded-lg px-3 py-2">
                Shown in {currency} for reference. You will pay <strong>{formatPeso(total)}</strong> in Philippine pesos.
              </p>
            )}

            {Number(installments) > 1 && (
              <p className="text-xs text-ink-muted">Paid in {installments} installments, about {money(total / Number(installments))} each. The last one is due 30 days before travel at the latest.</p>
            )}

            {submitError && (
              <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">{submitError}</p>
            )}

            <div className="hidden lg:block pt-1">
              <Button size="lg" className="w-full" loading={submitting} onClick={handleConfirm}>Confirm booking</Button>
            </div>

            <p className="text-[11px] text-ink-muted leading-snug">
              You can cancel before your travel date from My Bookings. Your booking stays pending until your payment is approved.
            </p>

          </div>

        </aside>

      </div>



      {/* Phone: the confirm button stays at the bottom of the screen */}
      <div className="booking-actions lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-cloud-200 px-4 py-3 flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] text-ink-muted">Total</p>
          <p className="text-lg font-black text-ink-primary leading-none">{money(total)}</p>
        </div>

        <Button size="lg" loading={submitting} onClick={handleConfirm}>Confirm booking</Button>
      </div>

    </div>
  );
}