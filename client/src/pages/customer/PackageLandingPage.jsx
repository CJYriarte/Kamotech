import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Heart,
  MapPin,
  Clock,
  CalendarDays,
  Users,
  CheckCircle,
  XCircle,
  ChevronLeft,
  ChevronRight,
  ChevronRight as Chevron,
  X,
  Minus,
  Plus,
  ShieldCheck,
  Wallet,
  Image as ImageIcon,
} from 'lucide-react';
import { supabase } from '../../services/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import BookingModal from '../../components/customer/BookingModal';
import {
  formatPeso,
  formatDate,
  getImages,
  localToday,
  promoBadge,
  fetchPackagePromotions,
  rememberViewed,
} from '../../utils/packageHelpers';



const TABS = [
  { key: 'packages', label: 'Book' },
  { key: 'about', label: 'About' },
  { key: 'itinerary', label: 'Itinerary' },
  { key: 'inclusions', label: 'Inclusions' },
];



function itineraryText(line) {
  if (typeof line === 'string') return line;
  if (line && typeof line === 'object') {
    return [line.title, line.description].filter(Boolean).join(' — ');
  }
  return '';
}



// Section heading with the red accent bar, like Klook's "| Packages"
function SectionTitle({ children }) {
  return (
    <h2 className="flex items-center gap-2 text-2xl font-bold text-ink-primary mb-5">
      <span className="w-1 h-6 rounded bg-brand-red" />
      {children}
    </h2>
  );
}



export default function PackageLandingPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [pkg, setPkg] = useState(null);
  const [departures, setDepartures] = useState([]);
  const [promos, setPromos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [departureId, setDepartureId] = useState('');
  const [travelDate, setTravelDate] = useState('');
  const [pax, setPax] = useState(1);

  const [activeTab, setActiveTab] = useState('packages');
  const [lightboxIndex, setLightboxIndex] = useState(null);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [confirmedId, setConfirmedId] = useState(null);
  const [isFavorite, setIsFavorite] = useState(false);



  useEffect(() => {
    loadPage();
    window.scrollTo(0, 0);
  }, [id]);



  useEffect(() => {
    if (!user) {
      setIsFavorite(false);
      return;
    }

    supabase
      .from('customer_favorites')
      .select('package_id')
      .eq('package_id', id)
      .then(({ data }) => setIsFavorite((data || []).length > 0));
  }, [user, id]);



  // Highlight the tab of the section currently on screen
  useEffect(() => {
    if (!pkg) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) setActiveTab(entry.target.id.replace('pkg-', ''));
        });
      },
      { rootMargin: '-30% 0px -60% 0px' }
    );

    TABS.forEach((tab) => {
      const el = document.getElementById(`pkg-${tab.key}`);
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [pkg]);



  const loadPage = async () => {
    setLoading(true);
    setNotFound(false);

    const { data: pkgRow, error } = await supabase.from('packages').select('*').eq('id', id).maybeSingle();

    if (error || !pkgRow) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    setPkg(pkgRow);
    setDepartureId('');
    setTravelDate('');
    setPax(1);
    rememberViewed(pkgRow.id);

    await Promise.all([loadDepartures(), fetchPackagePromotions(id).then(setPromos)]);

    setLoading(false);
  };



  const loadDepartures = async () => {
    const { data } = await supabase
      .from('package_departures')
      .select('*')
      .eq('package_id', id)
      .gte('departure_date', localToday())
      .order('departure_date', { ascending: true });

    setDepartures(data || []);
  };



  const toggleFavorite = async () => {
    if (!user) {
      navigate('/login');
      return;
    }

    const wasFavorite = isFavorite;
    setIsFavorite(!wasFavorite);

    const { error } = wasFavorite
      ? await supabase.from('customer_favorites').delete().eq('customer_id', user.id).eq('package_id', id)
      : await supabase.from('customer_favorites').insert({ customer_id: user.id, package_id: id });

    if (error) setIsFavorite(wasFavorite);
  };



  const scrollToSection = (key) => {
    const el = document.getElementById(`pkg-${key}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };



  const handleBookClick = () => {
    if (!user) {
      navigate('/login');
      return;
    }

    setBookingOpen(true);
  };



  const handleBookingSuccess = (bookingId) => {
    setBookingOpen(false);
    setConfirmedId(bookingId);
    loadDepartures();
  };



  const chooseDeparture = (d) => {
    setDepartureId(d.id);
    if (pax > d.slots_remaining) setPax(Math.max(1, d.slots_remaining));
  };



  if (loading) {
    return <div className="max-w-5xl mx-auto px-4 py-24 text-center text-ink-secondary text-sm">Loading package…</div>;
  }

  if (notFound || !pkg) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-24 text-center">
        <h1 className="text-2xl font-bold text-navy-main mb-2">Package not found</h1>
        <p className="text-ink-secondary text-sm mb-6">It may have been unpublished or removed.</p>
        <Link to="/packages" className="text-sky-primary font-semibold hover:underline">
          ← Back to all packages
        </Link>
      </div>
    );
  }



  const images = getImages(pkg);
  const hasDepartures = departures.length > 0;
  const selectedDeparture = departures.find((d) => d.id === departureId) || null;

  const expired = pkg.expires_at && new Date(pkg.expires_at) <= new Date();

  const soldOut = hasDepartures
    ? departures.every((d) => d.slots_remaining <= 0)
    : pkg.slots_remaining !== null && pkg.slots_remaining !== undefined && pkg.slots_remaining <= 0;

  const maxPax = Math.max(
    1,
    Math.min(20, selectedDeparture ? selectedDeparture.slots_remaining : pkg.slots_remaining ?? 20)
  );

  const canBook =
    !expired &&
    !soldOut &&
    (hasDepartures ? !!selectedDeparture && selectedDeparture.slots_remaining >= pax : !!travelDate);

  const itinerary = Array.isArray(pkg.itinerary) ? pkg.itinerary : [];
  const perDay = itinerary.length > 0 && itinerary.length === Number(pkg.duration_days);

  const total = Number(pkg.price_per_pax) * pax;

  // Gallery always has 5 tiles; missing photos show a soft placeholder
  const tiles = [0, 1, 2, 3, 4].map((i) => images[i] || null);



  return (
    <div className="bg-white pb-28 lg:pb-16">

      <div className="max-w-5xl mx-auto px-4">

        {/* Breadcrumb */}
        <nav className="text-sm text-ink-secondary py-4 flex flex-wrap items-center gap-1">
          <Link to="/" className="hover:text-sky-primary">Home</Link>
          <Chevron className="w-4 h-4 text-ink-muted" />
          <Link to={`/packages?category=${pkg.category}`} className="hover:text-sky-primary capitalize">{pkg.category}</Link>
          <Chevron className="w-4 h-4 text-ink-muted" />
          <Link to={`/packages?q=${encodeURIComponent(pkg.destination)}`} className="hover:text-sky-primary">{pkg.destination}</Link>
          <Chevron className="w-4 h-4 text-ink-muted" />
          <span className="text-ink-muted truncate max-w-[14rem]">{pkg.title}</span>
        </nav>



        {/* Gallery mosaic */}
        <div className="grid grid-cols-4 grid-rows-2 gap-2 h-[240px] md:h-[300px] rounded-xl overflow-hidden mb-6">
          {tiles.map((src, index) => {
            const big = index === 0;

            return (
              <button
                key={index}
                disabled={!src}
                onClick={() => src && setLightboxIndex(index)}
                className={`relative overflow-hidden bg-cloud-100 ${
                  big ? 'col-span-4 md:col-span-2 row-span-2' : 'hidden md:block'
                } ${src ? 'cursor-pointer' : 'cursor-default'}`}
              >
                {src ? (
                  <img src={src} alt={`${pkg.title} ${index + 1}`} className="w-full h-full object-cover hover:scale-105 transition-transform duration-300" />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-sky-primary/20 via-cloud-100 to-cyan-pale flex flex-col items-center justify-center text-ink-muted">
                    <ImageIcon className="w-6 h-6 mb-1 opacity-60" />
                    {big && <span className="text-sm font-medium">{pkg.destination}</span>}
                  </div>
                )}

                {index === 4 && images.length > 1 && (
                  <span className="absolute bottom-2 right-2 bg-black/60 text-white text-xs px-2 py-1 rounded flex items-center gap-1">
                    <ImageIcon className="w-3 h-3" /> {images.length}
                  </span>
                )}
              </button>
            );
          })}
        </div>



        <div className="grid grid-cols-1 lg:grid-cols-[1fr_266px] gap-8 items-start">

          {/* ================= Left column ================= */}
          <div className="min-w-0">

            <h1 className="text-2xl md:text-[28px] leading-tight font-bold text-ink-primary">{pkg.title}</h1>

            <span className="inline-block mt-3 text-xs font-semibold bg-sky-primary/10 text-sky-deep px-2.5 py-1 rounded capitalize">
              {pkg.category} package
            </span>

            <div className="flex items-center justify-between mt-4">
              <p className="text-sm text-ink-secondary">{pkg.destination}</p>

              <button onClick={toggleFavorite} className="flex items-center gap-1.5 text-sm text-ink-secondary hover:text-brand-red transition-colors">
                <Heart className={`w-4 h-4 ${isFavorite ? 'fill-brand-red text-brand-red' : ''}`} />
                Save to wishlist
              </button>
            </div>



            {/* Info rows */}
            <div className="mt-5 space-y-4 text-sm">

              <div className="flex items-start gap-3">
                <Clock className="w-5 h-5 text-ink-secondary shrink-0" />
                <div>
                  <p className="font-medium text-ink-primary">Suggested duration</p>
                  <p className="text-xs text-ink-muted">{pkg.duration_days} day{pkg.duration_days === 1 ? '' : 's'}</p>
                </div>
              </div>

              {pkg.best_travel_months && (
                <div className="flex items-start gap-3">
                  <CalendarDays className="w-5 h-5 text-ink-secondary shrink-0" />
                  <div>
                    <p className="font-medium text-ink-primary">Best time to travel</p>
                    <p className="text-xs text-ink-muted">{pkg.best_travel_months}</p>
                  </div>
                </div>
              )}

              <div className="flex items-start gap-3">
                <MapPin className="w-5 h-5 text-ink-secondary shrink-0" />
                <Link to={`/packages?q=${encodeURIComponent(pkg.destination)}`} className="underline text-ink-primary hover:text-sky-primary">
                  {pkg.destination}
                </Link>
              </div>

              <div className="flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-ink-secondary shrink-0" />
                <p className="text-ink-primary">Cancel online any time before your travel date</p>
              </div>

              <div className="flex items-start gap-3">
                <Wallet className="w-5 h-5 text-ink-secondary shrink-0" />
                <p className="text-ink-primary">Pay in full or in up to 5 installments</p>
              </div>

            </div>



            {/* Section tabs */}
            <div className="sticky top-[97px] z-30 bg-white border-b border-cloud-200 mt-8 -mx-4 px-4 overflow-x-auto">
              <div className="flex gap-7">
                {TABS.map((tab) => (
                  <button
                    key={tab.key}
                    onClick={() => scrollToSection(tab.key)}
                    className={`py-3 text-sm font-semibold whitespace-nowrap border-b-2 transition-colors ${
                      activeTab === tab.key
                        ? 'border-brand-red text-ink-primary'
                        : 'border-transparent text-ink-secondary hover:text-ink-primary'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>



            <div className="space-y-14 pt-10">

              {/* ---------- Packages / booking ---------- */}
              <section id="pkg-packages" className="scroll-mt-40">

                <SectionTitle>Select date &amp; travelers</SectionTitle>

                {expired ? (
                  <p className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-4 py-3">
                    This package has closed for booking.
                  </p>
                ) : soldOut ? (
                  <p className="text-sm text-ink-secondary bg-cloud-100 border border-cloud-200 rounded-lg px-4 py-3">
                    Sold out. Check back soon or browse other packages.
                  </p>
                ) : (
                  <div className="border border-cloud-200 rounded-xl p-5 space-y-6">

                    <div>
                      <p className="text-sm font-semibold text-ink-primary mb-3">
                        {hasDepartures ? 'Departure date' : 'Travel date'}
                      </p>

                      {hasDepartures ? (
                        <div className="flex flex-wrap gap-3">
                          {departures.map((d) => {
                            const full = d.slots_remaining <= 0;
                            const active = d.id === departureId;

                            return (
                              <button
                                key={d.id}
                                disabled={full}
                                onClick={() => chooseDeparture(d)}
                                className={`px-4 py-2 rounded-xl border text-left transition-colors ${
                                  full
                                    ? 'bg-cloud-100 border-cloud-200 text-ink-muted cursor-not-allowed'
                                    : active
                                    ? 'border-brand-red bg-red-50 text-brand-red'
                                    : 'border-cloud-200 bg-white text-ink-primary hover:border-ink-muted'
                                }`}
                              >
                                <span className="block text-sm font-semibold">{formatDate(d.departure_date)}</span>
                                <span className="block text-xs">
                                  {full ? 'Sold out' : `${d.slots_remaining} of ${d.total_slots} left`}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <div>
                          <input
                            type="date"
                            min={localToday()}
                            value={travelDate}
                            onChange={(e) => setTravelDate(e.target.value)}
                            className="px-4 py-2.5 rounded-xl border border-cloud-200 text-sm text-ink-primary focus:outline-none focus:border-brand-red"
                          />
                          <p className="text-xs text-ink-muted mt-2">This package has flexible dates. Pick the day you want to travel.</p>
                        </div>
                      )}
                    </div>



                    <div>
                      <p className="text-sm font-semibold text-ink-primary mb-3">Travelers</p>

                      <div className="inline-flex items-center border border-cloud-200 rounded-xl overflow-hidden">
                        <button
                          type="button"
                          onClick={() => setPax((p) => Math.max(1, p - 1))}
                          disabled={pax <= 1}
                          className="px-4 py-2.5 text-ink-secondary hover:bg-cloud-100 disabled:opacity-40"
                        >
                          <Minus className="w-4 h-4" />
                        </button>

                        <span className="px-6 text-sm font-bold text-ink-primary">{pax}</span>

                        <button
                          type="button"
                          onClick={() => setPax((p) => Math.min(maxPax, p + 1))}
                          disabled={pax >= maxPax}
                          className="px-4 py-2.5 text-ink-secondary hover:bg-cloud-100 disabled:opacity-40"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    </div>



                    <div className="flex flex-wrap items-center justify-between gap-4 pt-5 border-t border-cloud-200">

                      <div>
                        <p className="text-xs text-ink-muted">{formatPeso(pkg.price_per_pax)} × {pax} traveler{pax === 1 ? '' : 's'}</p>
                        <p className="text-2xl font-black text-ink-primary">{formatPeso(total)}</p>
                      </div>

                      <button
                        onClick={handleBookClick}
                        disabled={!canBook}
                        className="px-8 py-3 rounded-lg bg-brand-red hover:bg-brand-redDeep text-white font-bold text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {canBook ? 'Book now' : hasDepartures ? 'Select a departure date' : 'Select a travel date'}
                      </button>

                    </div>

                  </div>
                )}

              </section>



              {/* ---------- About ---------- */}
              <section id="pkg-about" className="scroll-mt-40">
                <SectionTitle>About this package</SectionTitle>

                <p className="text-ink-secondary leading-relaxed whitespace-pre-line">
                  {pkg.description || `Enjoy a ${pkg.duration_days}-day trip to ${pkg.destination}.`}
                </p>

                {pkg.expires_at && !expired && (
                  <p className="mt-4 text-xs text-brand-red font-semibold">
                    Booking closes {new Date(pkg.expires_at).toLocaleDateString('en-PH', { year: 'numeric', month: 'long', day: 'numeric' })}
                  </p>
                )}
              </section>



              {/* ---------- Itinerary ---------- */}
              <section id="pkg-itinerary" className="scroll-mt-40">
                <SectionTitle>Itinerary</SectionTitle>

                {itinerary.length === 0 ? (
                  <p className="text-sm text-ink-muted">The detailed itinerary will be shared soon.</p>
                ) : (
                  <ol className="relative border-l-2 border-cloud-200 ml-3 space-y-6">
                    {itinerary.map((line, index) => (
                      <li key={index} className="pl-6 relative">
                        <span className="absolute -left-[13px] top-0 w-6 h-6 rounded-full bg-sky-primary text-white text-xs font-bold flex items-center justify-center">
                          {index + 1}
                        </span>

                        <p className="text-xs font-bold uppercase tracking-wider text-sky-primary mb-1">
                          {perDay ? `Day ${index + 1}` : `Stop ${index + 1}`}
                        </p>
                        <p className="text-sm text-ink-secondary leading-relaxed">{itineraryText(line)}</p>
                      </li>
                    ))}
                  </ol>
                )}
              </section>



              {/* ---------- Inclusions ---------- */}
              <section id="pkg-inclusions" className="scroll-mt-40">
                <SectionTitle>What’s included</SectionTitle>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

                  <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-5">
                    <h3 className="text-sm font-semibold text-emerald-700 flex items-center gap-1.5 mb-3">
                      <CheckCircle className="w-4 h-4" /> Inclusions
                    </h3>
                    <ul className="text-sm text-ink-secondary space-y-1.5">
                      {Array.isArray(pkg.inclusions) && pkg.inclusions.length > 0
                        ? pkg.inclusions.map((item, i) => <li key={i}>• {item}</li>)
                        : <li className="text-ink-muted">Not specified</li>}
                    </ul>
                  </div>

                  <div className="bg-rose-50 border border-rose-100 rounded-xl p-5">
                    <h3 className="text-sm font-semibold text-rose-600 flex items-center gap-1.5 mb-3">
                      <XCircle className="w-4 h-4" /> Exclusions
                    </h3>
                    <ul className="text-sm text-ink-secondary space-y-1.5">
                      {Array.isArray(pkg.exclusions) && pkg.exclusions.length > 0
                        ? pkg.exclusions.map((item, i) => <li key={i}>• {item}</li>)
                        : <li className="text-ink-muted">Not specified</li>}
                    </ul>
                  </div>

                </div>
              </section>

            </div>

          </div>



          {/* ================= Right column ================= */}
          <aside className="hidden lg:block lg:sticky lg:top-[7.5rem] space-y-3">

            <div className="border border-cloud-200 rounded-xl p-5">
              <p className="text-xl font-bold text-ink-primary mb-4">
                From {formatPeso(pkg.price_per_pax)}
                <span className="text-xs font-normal text-ink-muted"> / pax</span>
              </p>

              <button
                onClick={() => scrollToSection('packages')}
                className="w-full py-3 rounded-lg bg-brand-red hover:bg-brand-redDeep text-white font-bold text-sm transition-colors"
              >
                Check availability
              </button>
            </div>

            <div className="border border-cloud-200 rounded-xl p-5">
              <p className="text-sm font-bold text-ink-primary mb-3">Promo codes</p>

              {promos.length === 0 ? (
                <p className="text-xs text-ink-muted">No promotions for this package right now.</p>
              ) : (
                <div className="space-y-2">
                  {promos.map((promo) => (
                    <div key={promo.id} className="flex items-center justify-between gap-2">
                      <span className="text-xs text-ink-secondary line-clamp-1">{promo.name}</span>
                      <span className="text-[11px] font-bold text-brand-red border border-brand-red/40 rounded px-1.5 py-0.5 whitespace-nowrap">
                        {promoBadge(promo)}
                      </span>
                    </div>
                  ))}
                  <p className="text-[11px] text-ink-muted pt-1">Applied automatically at checkout.</p>
                </div>
              )}
            </div>

          </aside>

        </div>

      </div>



      {/* Mobile bottom bar */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-cloud-200 px-4 py-3 flex items-center justify-between gap-3 shadow-softLg">
        <div>
          <span className="text-xs text-ink-muted">From</span>
          <p className="text-lg font-black text-ink-primary leading-none">{formatPeso(pkg.price_per_pax)}</p>
        </div>

        <button
          onClick={() => scrollToSection('packages')}
          className="px-6 py-2.5 rounded-lg bg-brand-red text-white font-bold text-sm"
        >
          Check availability
        </button>
      </div>



      {/* Lightbox */}
      {lightboxIndex !== null && images.length > 0 && (
        <div className="fixed inset-0 z-[70] bg-navy-main/90 flex items-center justify-center p-4" onClick={() => setLightboxIndex(null)}>

          <button className="absolute top-4 right-4 p-2 text-white" onClick={() => setLightboxIndex(null)}>
            <X className="w-6 h-6" />
          </button>

          <button
            className="absolute left-4 p-2 text-white"
            onClick={(e) => { e.stopPropagation(); setLightboxIndex((i) => (i - 1 + images.length) % images.length); }}
          >
            <ChevronLeft className="w-8 h-8" />
          </button>

          <img
            src={images[lightboxIndex]}
            alt={`${pkg.title} ${lightboxIndex + 1}`}
            className="max-h-[85vh] max-w-full rounded-xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />

          <button
            className="absolute right-4 p-2 text-white"
            onClick={(e) => { e.stopPropagation(); setLightboxIndex((i) => (i + 1) % images.length); }}
          >
            <ChevronRight className="w-8 h-8" />
          </button>

        </div>
      )}



      {/* Booking form */}
      <BookingModal
        pkg={bookingOpen ? pkg : null}
        departures={departures}
        initialDepartureId={departureId}
        initialTravelDate={travelDate}
        initialPax={pax}
        onClose={() => setBookingOpen(false)}
        onSuccess={handleBookingSuccess}
      />



      {/* Confirmation */}
      {confirmedId && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-navy-main/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 text-center shadow-softLg">

            <h2 className="text-lg font-bold text-navy-main mb-2">Booking confirmed! 🎉</h2>

            <p className="text-ink-secondary text-sm mb-1">Your booking is now pending.</p>
            <p className="text-xs text-ink-muted mb-5 break-all">Booking ID: {confirmedId}</p>

            <button
              onClick={() => navigate('/dashboard')}
              className="w-full py-3 rounded-lg bg-brand-red hover:bg-brand-redDeep text-white font-bold text-sm mb-2"
            >
              View my bookings
            </button>

            <button
              onClick={() => setConfirmedId(null)}
              className="w-full py-2.5 rounded-lg border border-cyan-pale text-ink-secondary font-semibold text-sm hover:border-sky-primary"
            >
              Keep browsing
            </button>

          </div>
        </div>
      )}

    </div>
  );
}