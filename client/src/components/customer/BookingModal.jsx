import React, { useEffect, useState } from 'react';
import { X, Minus, Plus } from 'lucide-react';
import { supabase } from '../../services/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';
import TravelerForm, { normalizeTravelers, travelersComplete } from './TravelerForm';
import {
  formatPeso,
  formatDate,
  localToday,
  calcDiscount,
  promoLabel,
} from '../../utils/packageHelpers';



const inputClass =
  'w-full px-3 py-2 rounded-lg border border-cyan-pale bg-white text-sm text-navy-main placeholder-ink-muted focus:outline-none focus:ring-2 focus:ring-sky-primary';



export default function BookingModal({
  pkg,
  departures = [],
  initialDepartureId = '',
  initialTravelDate = '',
  initialPax = 1,
  onClose,
  onSuccess,
}) {
  const { money, currency, isConverted } = useCurrency();
  const { profile } = useAuth();

  const [step, setStep] = useState(1);
  const [pax, setPax] = useState(1);
  const [departureId, setDepartureId] = useState('');
  const [travelDate, setTravelDate] = useState('');
  const [travelers, setTravelers] = useState([]);
  const [installments, setInstallments] = useState(1);
  const [promos, setPromos] = useState([]);
  const [promoId, setPromoId] = useState('');
  const [specialRequests, setSpecialRequests] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');



  // Reset the form every time the modal opens for a package
  useEffect(() => {
    if (!pkg) return;

    const startPax = Math.max(1, Number(initialPax) || 1);

    setStep(1);
    setPax(startPax);
    setDepartureId(initialDepartureId || '');
    setTravelDate(initialTravelDate || '');
    setTravelers(normalizeTravelers([], startPax, profile?.full_name || ''));
    setInstallments(1);
    setPromoId('');
    setSpecialRequests('');
    setError('');
    setLoading(false);

    loadPromotions(pkg.id, startPax);
  }, [pkg?.id]);



  const loadPromotions = async (packageId, startPax) => {
    const { data } = await supabase
      .from('promotion_packages')
      .select('promotions(id, name, discount_type, discount_value, start_date, end_date, is_active)')
      .eq('package_id', packageId);

    const today = localToday();

    const valid = (data || [])
      .map((row) => row.promotions)
      .filter((p) => p && p.is_active && p.start_date <= today && p.end_date >= today);

    setPromos(valid);

    // Pre-select the promotion that saves the most
    if (valid.length > 0 && pkg) {
      const subtotal = Number(pkg.price_per_pax) * startPax;
      const best = valid.reduce((a, b) => (calcDiscount(b, subtotal) > calcDiscount(a, subtotal) ? b : a));
      setPromoId(best.id);
    }
  };



  const hasDepartures = departures.length > 0;
  const departure = departures.find((d) => d.id === departureId) || null;

  const maxPax = pkg
    ? Math.max(1, Math.min(20, departure ? departure.slots_remaining : pkg.slots_remaining ?? 20))
    : 1;

  const subtotal = pkg ? Number(pkg.price_per_pax) * pax : 0;
  const selectedPromo = promos.find((p) => p.id === promoId) || null;
  const discount = selectedPromo ? calcDiscount(selectedPromo, subtotal) : 0;
  const total = subtotal - discount;



  const changePax = (next) => {
    const clamped = Math.max(1, Math.min(maxPax, next));
    setPax(clamped);
    setTravelers((prev) => normalizeTravelers(prev, clamped));
  };



  const changeDeparture = (id) => {
    setDepartureId(id);

    const d = departures.find((x) => x.id === id);

    if (d && pax > d.slots_remaining) {
      const clamped = Math.max(1, Math.min(20, d.slots_remaining));
      setPax(clamped);
      setTravelers((prev) => normalizeTravelers(prev, clamped));
    }
  };



  const goNext = () => {
    setError('');

    if (hasDepartures && !departureId) {
      setError('Please choose a departure date.');
      return;
    }

    if (!hasDepartures && !travelDate) {
      setError('Please select a travel date.');
      return;
    }

    if (!travelersComplete(travelers)) {
      setError('Please enter the full name of every traveler.');
      return;
    }

    setStep(2);
  };



  const handleConfirm = async () => {
    setError('');
    setLoading(true);

    const { data, error: rpcError } = await supabase.rpc('create_booking', {
      p_package_id: pkg.id,
      p_pax_count: pax,
      p_travel_date: departure ? departure.departure_date : travelDate,
      p_installment_count: Number(installments),
      p_departure_id: departure ? departure.id : null,
      p_travelers: travelers,
      p_special_requests: specialRequests.trim() || null,
      p_promotion_id: promoId || null,
    });

    setLoading(false);

    if (rpcError) {
      setError(rpcError.message);
      return;
    }

    onSuccess(data);
  };



  if (!pkg) return null;



  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-navy-main/50 backdrop-blur-sm">

      <div className="bg-white border border-cyan-pale rounded-2xl max-w-2xl w-full max-h-[92vh] overflow-y-auto shadow-softLg">

        {/* Header */}
        <div className="sticky top-0 z-10 bg-white border-b border-cyan-pale px-6 py-4 flex items-start justify-between gap-4">

          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-sky-primary">
              Step {step} of 2 · {step === 1 ? 'Trip & travelers' : 'Payment & review'}
            </p>
            <h2 className="text-lg font-bold text-navy-main">{pkg.title}</h2>
          </div>

          <button onClick={onClose} className="p-2 rounded-full text-ink-secondary hover:text-brand-red transition-colors">
            <X className="w-5 h-5" />
          </button>

        </div>



        <div className="p-6 space-y-6">

          {step === 1 && (
            <>
              {/* Trip */}
              <div className="space-y-4">

                <div>
                  <label className="text-xs text-ink-muted block mb-1">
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
                            disabled={full}
                            onClick={() => changeDeparture(d.id)}
                            className={`text-left px-3 py-2 rounded-lg border text-sm transition-colors ${
                              full
                                ? 'bg-cloud-100 text-ink-muted border-cloud-200 cursor-not-allowed'
                                : active
                                ? 'border-sky-primary bg-sky-primary/10 text-navy-main'
                                : 'border-cyan-pale bg-white text-ink-secondary hover:border-sky-primary'
                            }`}
                          >
                            <span className="font-semibold block">{formatDate(d.departure_date)}</span>
                            <span className="text-xs">
                              {full ? 'Sold out' : `${d.slots_remaining} slot${d.slots_remaining === 1 ? '' : 's'} left`}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <input
                      type="date"
                      min={localToday()}
                      value={travelDate}
                      onChange={(e) => setTravelDate(e.target.value)}
                      className={inputClass}
                    />
                  )}
                </div>

                <div>
                  <label className="text-xs text-ink-muted block mb-1">Number of travelers</label>

                  <div className="inline-flex items-center border border-cyan-pale rounded-lg overflow-hidden">
                    <button
                      type="button"
                      onClick={() => changePax(pax - 1)}
                      disabled={pax <= 1}
                      className="px-3 py-2 text-ink-secondary hover:bg-cloud-100 disabled:opacity-40"
                    >
                      <Minus className="w-4 h-4" />
                    </button>

                    <span className="px-5 text-sm font-bold text-navy-main">{pax}</span>

                    <button
                      type="button"
                      onClick={() => changePax(pax + 1)}
                      disabled={pax >= maxPax}
                      className="px-3 py-2 text-ink-secondary hover:bg-cloud-100 disabled:opacity-40"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>

                  <p className="text-xs text-ink-muted mt-1">Up to {maxPax} traveler{maxPax === 1 ? '' : 's'} for this booking.</p>
                </div>

              </div>



              {/* Travelers */}
              <div>
                <h3 className="text-sm font-bold text-navy-main mb-3">Traveler details</h3>
                <TravelerForm travelers={travelers} onChange={setTravelers} />
              </div>
            </>
          )}



          {step === 2 && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

                <div>
                  <label className="text-xs text-ink-muted block mb-1">Payment plan</label>
                  <select value={installments} onChange={(e) => setInstallments(e.target.value)} className={inputClass}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n === 1 ? 'Pay in full' : `${n} installments`}
                      </option>
                    ))}
                  </select>
                  <p className="text-xs text-ink-muted mt-1">Installments are due every 14 days.</p>
                </div>

                <div>
                  <label className="text-xs text-ink-muted block mb-1">Promotion</label>
                  <select value={promoId} onChange={(e) => setPromoId(e.target.value)} className={inputClass}>
                    <option value="">No promotion</option>
                    {promos.map((p) => (
                      <option key={p.id} value={p.id}>
                        {promoLabel(p)}
                      </option>
                    ))}
                  </select>
                  {promos.length === 0 && (
                    <p className="text-xs text-ink-muted mt-1">No promotions available for this package right now.</p>
                  )}
                </div>

              </div>

              <div>
                <label className="text-xs text-ink-muted block mb-1">Special requests (optional)</label>
                <textarea
                  rows={3}
                  value={specialRequests}
                  onChange={(e) => setSpecialRequests(e.target.value)}
                  placeholder="Dietary needs, mobility assistance, celebrations…"
                  className={inputClass}
                />
              </div>



              {/* Summary */}
              <div className="bg-cloud-50 border border-cyan-pale rounded-xl p-4 space-y-2 text-sm">

                <div className="flex justify-between text-ink-secondary">
                  <span>{departure ? formatDate(departure.departure_date) : formatDate(travelDate)}</span>
                  <span>{pax} traveler{pax === 1 ? '' : 's'}</span>
                </div>

                <div className="flex justify-between text-ink-secondary">
                  <span>{money(pkg.price_per_pax)} × {pax}</span>
                  <span>{money(subtotal)}</span>
                </div>

                {discount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Promotion discount</span>
                    <span>− {money(discount)}</span>
                  </div>
                )}

                <div className="flex justify-between pt-2 border-t border-cyan-pale">
                  <span className="font-bold text-navy-main">Total</span>
                  <span className="text-xl font-black text-navy-main">{money(total)}</span>
                </div>

                {isConverted && (
                  <p className="text-xs text-ink-muted bg-cloud-50 border border-cyan-pale rounded-lg px-3 py-2">
                    Shown in {currency} for your reference. You will pay <strong>{formatPeso(total)}</strong> in Philippine pesos.
                  </p>
                )}

                {Number(installments) > 1 && (
                  <p className="text-xs text-ink-muted">
                    About {money(total / Number(installments))} per installment.
                  </p>
                )}

              </div>
            </>
          )}



          {error && (
            <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">{error}</p>
          )}

        </div>



        {/* Footer */}
        <div className="sticky bottom-0 bg-white border-t border-cyan-pale px-6 py-4 flex items-center justify-between gap-3">

          {step === 2 ? (
            <button
              onClick={() => { setError(''); setStep(1); }}
              className="px-4 py-2.5 rounded-lg border border-cyan-pale text-sm font-semibold text-ink-secondary hover:border-sky-primary"
            >
              Back
            </button>
          ) : (
            <span className="text-sm text-ink-secondary">
              Total so far: <strong className="text-navy-main">{money(subtotal)}</strong>
            </span>
          )}

          {step === 1 ? (
            <button
              onClick={goNext}
              className="px-6 py-2.5 rounded-lg bg-sky-primary hover:bg-sky-deep text-white font-bold text-sm"
            >
              Continue
            </button>
          ) : (
            <button
              onClick={handleConfirm}
              disabled={loading}
              className="px-6 py-2.5 rounded-lg bg-sky-primary hover:bg-sky-deep text-white font-bold text-sm disabled:opacity-60"
            >
              {loading ? 'Booking…' : 'Confirm Booking'}
            </button>
          )}

        </div>

      </div>

    </div>
  );
}