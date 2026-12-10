import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Search,
  MapPin,
  Globe,
  Ship,
  GraduationCap,
  LayoutGrid,
  Sparkles,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import PackageCard from '../../components/customer/PackageCard';
import { PROMOTIONS_ENABLED } from '../../utils/features';
import { supabase } from '../../services/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import {
  getImages,
  getRecentIds,
  formatDate,
  localToday,
  promoBadge,
} from '../../utils/packageHelpers';
import bgHome from '../../assets/branding/bg-home.png';



const CATEGORIES = [
  { key: 'all', label: 'All packages', icon: LayoutGrid },
  { key: 'domestic', label: 'Domestic', icon: MapPin },
  { key: 'international', label: 'International', icon: Globe },
  { key: 'cruise', label: 'Cruises', icon: Ship },
  { key: 'educational', label: 'Educational', icon: GraduationCap },
];



/*
  CHANGED (package type filter): the package types customers can filter by.
  'all' means no type filter. The other keys are the values saved in packages.package_type.
  A normal package has no type, so it is hidden when a type is chosen.
*/
const PACKAGE_TYPES = [
  { key: 'all', label: 'All types' },
  { key: 'group_departure', label: 'Group Departure' },
  { key: 'land_arrangement', label: 'Land Arrangement' },
];



const CATEGORY_ROWS = [
  { key: 'domestic', title: 'Domestic getaways' },
  { key: 'international', title: 'International adventures' },
  { key: 'cruise', title: 'Cruise escapes' },
  { key: 'educational', title: 'Educational trips' },
];



const TILE_GRADIENTS = [
  'from-sky-primary to-navy-main',
  'from-brand-red to-navy-main',
  'from-navy-main to-sky-primary',
  'from-gold to-navy-main',
];



const OFFER_GRADIENTS = [
  'from-brand-red to-navy-main',
  'from-sky-primary to-navy-main',
  'from-gold to-brand-red',
];



/* ---------- small building blocks ---------- */

function Section({ title, seeMoreTo, children }) {
  return (
    <section className="mt-12">
      <div className="flex items-end justify-between mb-5">
        <h2 className="text-2xl font-bold text-ink-primary">{title}</h2>

        {seeMoreTo && (
          <Link to={seeMoreTo} className="text-sm underline text-ink-primary hover:text-sky-primary">
            See more
          </Link>
        )}
      </div>

      {children}
    </section>
  );
}



// A row that scrolls sideways with a round arrow button, like Klook
function ScrollRow({ children }) {
  const ref = useRef(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);

  const update = () => {
    const el = ref.current;
    if (!el) return;

    setCanLeft(el.scrollLeft > 4);
    setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  };

  useEffect(() => {
    update();

    const el = ref.current;
    if (!el) return;

    el.addEventListener('scroll', update);
    window.addEventListener('resize', update);

    return () => {
      el.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [children]);

  const scrollBy = (direction) => {
    const el = ref.current;
    if (el) el.scrollBy({ left: direction * el.clientWidth * 0.8, behavior: 'smooth' });
  };

  return (
    <div className="relative">

      <div
        ref={ref}
        className="flex gap-4 overflow-x-auto scroll-smooth pb-2"
        style={{ scrollbarWidth: 'none' }}
      >
        {children}
      </div>

      {canLeft && (
        <button
          onClick={() => scrollBy(-1)}
          className="hidden md:flex absolute -left-4 top-[35%] w-9 h-9 items-center justify-center rounded-full bg-white border border-cloud-200 shadow-soft text-ink-primary hover:bg-cloud-100"
          aria-label="Scroll left"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
      )}

      {canRight && (
        <button
          onClick={() => scrollBy(1)}
          className="hidden md:flex absolute -right-4 top-[35%] w-9 h-9 items-center justify-center rounded-full bg-white border border-cloud-200 shadow-soft text-ink-primary hover:bg-cloud-100"
          aria-label="Scroll right"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      )}

    </div>
  );
}



/* ---------- page ---------- */

export default function ExplorePage() {
  const [packages, setPackages] = useState([]);
  const [promotions, setPromotions] = useState([]);
  const [recent, setRecent] = useState([]);
  const [loading, setLoading] = useState(true);
  const [favoriteIds, setFavoriteIds] = useState(new Set());

  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const q = (searchParams.get('q') || '').trim();
  const category = searchParams.get('category') || 'all';

  /* CHANGED: the type comes from the address bar, so we only accept the known values */
  const typeParam = searchParams.get('type') || 'all';
  const type = PACKAGE_TYPES.some((t) => t.key === typeParam) ? typeParam : 'all';

  const [heroSearch, setHeroSearch] = useState(q);



  useEffect(() => { loadAll(); }, []);

  useEffect(() => { setHeroSearch(q); }, [q]);

  useEffect(() => {
    if (user) fetchFavorites();
    else setFavoriteIds(new Set());
  }, [user]);



  const loadAll = async () => {
    setLoading(true);

    const today = localToday();

    const [pkgRes, promoRes] = await Promise.all([
      supabase
        .from('packages')
        .select('*')
        .eq('status', 'published')
        .eq('is_active', true)
        .order('created_at', { ascending: false }),

      supabase
        .from('promotions')
        .select('id, name, discount_type, discount_value, start_date, end_date, promotion_packages(package_id)')
        .eq('is_active', true)
        .lte('start_date', today)
        .gte('end_date', today),
    ]);

    // Expired packages are no longer bookable, so they are hidden from customers
    const now = new Date();
    const live = (pkgRes.data || []).filter((p) => !p.expires_at || new Date(p.expires_at) > now);

    setPackages(live);
    setPromotions(promoRes.data || []);

    const ids = getRecentIds();

    if (ids.length > 0) {
      const { data } = await supabase.from('packages').select('*').in('id', ids);
      const ordered = ids.map((id) => (data || []).find((p) => p.id === id)).filter(Boolean);
      setRecent(ordered);
    }

    setLoading(false);
  };



  const fetchFavorites = async () => {
    const { data } = await supabase.from('customer_favorites').select('package_id');
    setFavoriteIds(new Set((data || []).map((f) => f.package_id)));
  };



  const handleToggleFavorite = async (packageId) => {
    if (!user) { navigate('/login'); return; }

    const isCurrentlyFavorite = favoriteIds.has(packageId);

    setFavoriteIds((prev) => {
      const next = new Set(prev);
      isCurrentlyFavorite ? next.delete(packageId) : next.add(packageId);
      return next;
    });

    if (isCurrentlyFavorite) {
      const { error } = await supabase.from('customer_favorites').delete().eq('customer_id', user.id).eq('package_id', packageId);
      if (error) fetchFavorites();
    } else {
      const { error } = await supabase.from('customer_favorites').insert({ customer_id: user.id, package_id: packageId });
      if (error) fetchFavorites();
    }
  };



  const openPackage = (pkg) => navigate(`/packages/${pkg.id}`);

  const submitHeroSearch = (e) => {
    e.preventDefault();

    const text = heroSearch.trim();
    navigate(text ? `/packages?q=${encodeURIComponent(text)}` : '/packages');
  };

  const pickCategory = (key) => {
    const params = new URLSearchParams();

    if (key !== 'all') params.set('category', key);
    if (type !== 'all') params.set('type', type);
    if (q) params.set('q', q);

    const qs = params.toString();
    navigate(qs ? `/packages?${qs}` : '/packages');
  };

  /* CHANGED: choose a package type and keep the category and the search text */
  const pickType = (key) => {
    const params = new URLSearchParams();

    if (category !== 'all') params.set('category', category);
    if (key !== 'all') params.set('type', key);
    if (q) params.set('q', q);

    const qs = params.toString();
    navigate(qs ? `/packages?${qs}` : '/packages');
  };



  /* ----- derived data ----- */

  const filtered = useMemo(() => {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);

    return packages.filter((p) => {
      if (category !== 'all' && p.category !== category) return false;
      if (type !== 'all' && p.package_type !== type) return false;

      const haystack = [p.title, p.destination, p.description, p.category, p.best_travel_months]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return terms.every((t) => haystack.includes(t));
    });
  }, [packages, q, category, type]);

  const destinations = useMemo(() => {
    const map = new Map();

    packages.forEach((p) => {
      const raw = (p.destination || '').trim().replace(/\s+/g, ' ');
      if (!raw) return;

      // "japan", "Japan" and "JAPAN" are one destination
      const key = raw.toLowerCase();
      const nice = raw.replace(/\b\w/g, (c) => c.toUpperCase());

      const entry = map.get(key) || { name: nice, count: 0, image: null };
      entry.count += 1;
      if (!entry.image) entry.image = getImages(p)[0] || null;
      map.set(key, entry);
    });

    return [...map.values()].sort((a, b) => b.count - a.count).slice(0, 10);
  }, [packages]);

  const closingSoon = useMemo(() => {
    const limit = Date.now() + 30 * 24 * 60 * 60 * 1000;

    return packages
      .filter((p) => p.expires_at && new Date(p.expires_at).getTime() <= limit)
      .sort((a, b) => new Date(a.expires_at) - new Date(b.expires_at));
  }, [packages]);

  const isSearching = q !== '' || category !== 'all' || type !== 'all';



  const renderCard = (pkg, fixedWidth = true) => (
    <div key={pkg.id} className={fixedWidth ? 'w-[232px] shrink-0' : ''}>
      <PackageCard
        pkg={pkg}
        onSelect={openPackage}
        onToggleFavorite={handleToggleFavorite}
        isFavorite={favoriteIds.has(pkg.id)}
      />
    </div>
  );



  return (
    <div className="bg-white min-h-screen pb-20">

      {/* ---------- Hero ---------- */}
      <section className="relative h-[300px] bg-cover bg-center" style={{ backgroundImage: `url(${bgHome})` }}>

        <div className="absolute inset-0 bg-gradient-to-r from-navy-main/80 via-navy-main/40 to-transparent" />

        <div className="relative z-10 max-w-5xl mx-auto px-4 h-full flex flex-col justify-center">

          <h1 className="text-4xl md:text-5xl font-black text-white">Your next journey starts here</h1>

          <p className="text-white/90 text-sm md:text-base mt-2 max-w-xl">
            Handcrafted pilgrimage tours, leisure escapes and educational trips, ready to book.
          </p>

          <form onSubmit={submitHeroSearch} className="mt-6 flex items-center bg-white rounded-lg p-1.5 max-w-3xl shadow-softLg">

            <Search className="w-5 h-5 text-ink-muted ml-3 shrink-0" />

            <input
              type="text"
              value={heroSearch}
              onChange={(e) => setHeroSearch(e.target.value)}
              placeholder="Search destinations or packages, e.g. Boracay"
              className="flex-1 min-w-0 px-3 py-2.5 text-sm text-navy-main placeholder-ink-muted focus:outline-none"
            />

            <button type="submit" className="px-8 py-2.5 rounded-md bg-sky-primary hover:bg-sky-deep text-white font-bold text-sm transition-colors">
              Search
            </button>

          </form>

        </div>

      </section>



      <div className="max-w-5xl mx-auto px-4">

        {/* ---------- Category boxes ---------- */}
        <div className="grid grid-cols-3 md:grid-cols-6 gap-3 md:gap-4 mt-7">

          {CATEGORIES.map(({ key, label, icon: Icon }) => {
            const active = category === key;

            return (
              <button
                key={key}
                onClick={() => pickCategory(key)}
                className={`flex flex-col items-center justify-center gap-2 h-20 rounded-lg border bg-white text-xs font-medium transition-colors ${
                  active ? 'border-sky-primary text-sky-primary' : 'border-cloud-200 text-ink-primary hover:border-ink-muted'
                }`}
              >
                <Icon className={`w-6 h-6 ${active ? 'text-sky-primary' : 'text-sky-primary'}`} />
                {label}
              </button>
            );
          })}

          <Link
            to="/trip-matcher"
            className="flex flex-col items-center justify-center gap-2 h-20 rounded-lg border border-amber-200 bg-amber-50 text-xs font-semibold text-amber-700 hover:border-amber-400 transition-colors"
          >
            <Sparkles className="w-6 h-6" />
            Find My Trip
          </Link>

        </div>



        {/* ---------- Package type filter (CHANGED) ---------- */}
        <div className="flex flex-wrap items-center gap-2 mt-4" role="group" aria-label="Package type">

          <span className="text-xs font-semibold text-ink-secondary mr-1">Package type</span>

          {PACKAGE_TYPES.map(({ key, label }) => {
            const active = type === key;

            return (
              <button
                key={key}
                type="button"
                onClick={() => pickType(key)}
                aria-pressed={active}
                className={`px-3.5 py-1.5 rounded-full border text-xs font-semibold transition-colors ${
                  active
                    ? 'border-sky-primary bg-sky-primary/10 text-sky-deep'
                    : 'border-cloud-200 bg-white text-ink-secondary hover:border-ink-muted'
                }`}
              >
                {label}
              </button>
            );
          })}

        </div>



        {loading ? (
          <p className="text-center text-sm text-ink-secondary mt-16">Loading packages…</p>
        ) : isSearching ? (

          /* ---------- Search / category results ---------- */
          <section className="mt-10">

            <div className="flex flex-wrap items-end justify-between gap-2 mb-5">

              <h2 className="text-2xl font-bold text-ink-primary">
                {q
                  ? `Results for “${q}”`
                  : type !== 'all'
                  ? `${PACKAGE_TYPES.find((t) => t.key === type)?.label} · ${CATEGORIES.find((c) => c.key === category)?.label || 'All packages'}`
                  : `${CATEGORIES.find((c) => c.key === category)?.label} packages`}
              </h2>

              <p className="text-sm text-ink-muted">
                {filtered.length} package{filtered.length === 1 ? '' : 's'} found ·{' '}
                <Link to="/packages" className="underline hover:text-sky-primary">Clear filters</Link>
              </p>

            </div>

            {filtered.length === 0 ? (
              <div className="border border-cloud-200 rounded-xl p-10 text-center">
                <p className="text-ink-secondary text-sm mb-3">No packages match that search.</p>

                <Link to="/trip-matcher" className="text-sm font-semibold text-amber-700 hover:underline">
                  ✨ Describe your dream trip in Find My Trip
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-8">
                {filtered.map((pkg) => renderCard(pkg, false))}
              </div>
            )}

          </section>

        ) : packages.length === 0 ? (
          <p className="text-center text-sm text-ink-secondary mt-16">No packages are available yet. Please check back soon.</p>
        ) : (
          <>

            {/* ---------- Offers for you (real promotions) ---------- */}
            {PROMOTIONS_ENABLED && promotions.length > 0 && (
              <Section title="Offers for you">
                <ScrollRow>
                  {promotions.map((promo, i) => {
                    const firstPackageId = promo.promotion_packages?.[0]?.package_id;

                    return (
                      <button
                        key={promo.id}
                        onClick={() => firstPackageId && navigate(`/packages/${firstPackageId}`)}
                        className={`relative shrink-0 w-[311px] h-[133px] rounded-xl p-5 text-left text-white overflow-hidden bg-gradient-to-br ${OFFER_GRADIENTS[i % OFFER_GRADIENTS.length]}`}
                      >
                        <span className="text-[11px] font-bold uppercase tracking-wider bg-white/20 px-2 py-0.5 rounded">
                          Limited-time offer
                        </span>

                        <p className="text-lg font-black mt-2 leading-tight line-clamp-1">{promo.name}</p>

                        <p className="text-2xl font-black">{promoBadge(promo)}</p>

                        <p className="text-xs text-white/80 mt-1">Valid until {formatDate(promo.end_date)}</p>
                      </button>
                    );
                  })}
                </ScrollRow>
              </Section>
            )}



            {/* ---------- Recently viewed ---------- */}
            {recent.length > 0 && (
              <Section title="Recently viewed">
                <ScrollRow>
                  {recent.map((pkg) => (
                    <button key={pkg.id} onClick={() => openPackage(pkg)} className="w-[147px] shrink-0 text-left group">
                      <div className="h-[92px] rounded-lg overflow-hidden bg-cloud-100">
                        {getImages(pkg)[0] ? (
                          <img src={getImages(pkg)[0]} alt={pkg.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-sky-primary/25 to-cyan-pale flex items-center justify-center">
                            <MapPin className="w-5 h-5 text-ink-muted" />
                          </div>
                        )}
                      </div>

                      <p className="text-sm font-semibold text-ink-primary mt-2 line-clamp-2 leading-snug">{pkg.title}</p>
                    </button>
                  ))}
                </ScrollRow>
              </Section>
            )}



            {/* ---------- Where to next? ---------- */}
            {destinations.length > 0 && (
              <Section title="Where to next?" seeMoreTo="/packages">
                <ScrollRow>
                  {destinations.map((dest, i) => (
                    <button
                      key={dest.name}
                      onClick={() => navigate(`/packages?q=${encodeURIComponent(dest.name)}`)}
                      className={`relative shrink-0 w-[147px] h-[196px] rounded-xl overflow-hidden text-left text-white bg-gradient-to-br ${TILE_GRADIENTS[i % TILE_GRADIENTS.length]}`}
                    >
                      {dest.image && <img src={dest.image} alt={dest.name} className="absolute inset-0 w-full h-full object-cover" />}

                      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />

                      <div className="absolute bottom-3 left-3 right-3">
                        <p className="font-bold leading-tight line-clamp-2">{dest.name}</p>
                        <p className="text-xs text-white/85">{dest.count} package{dest.count === 1 ? '' : 's'}</p>
                      </div>
                    </button>
                  ))}
                </ScrollRow>
              </Section>
            )}



            {/* ---------- Newly added ---------- */}
            <Section title="Newly added">
              <ScrollRow>{packages.slice(0, 10).map((pkg) => renderCard(pkg))}</ScrollRow>
            </Section>



            {/* ---------- Closing soon ---------- */}
            {closingSoon.length > 0 && (
              <Section title="Closing soon">
                <ScrollRow>{closingSoon.slice(0, 10).map((pkg) => renderCard(pkg))}</ScrollRow>
              </Section>
            )}



            {/* ---------- One row per category ---------- */}
            {CATEGORY_ROWS.map(({ key, title }) => {
              const list = packages.filter((p) => p.category === key);
              if (list.length === 0) return null;

              return (
                <Section key={key} title={title} seeMoreTo={`/packages?category=${key}`}>
                  <ScrollRow>{list.slice(0, 10).map((pkg) => renderCard(pkg))}</ScrollRow>
                </Section>
              );
            })}

          </>
        )}

      </div>

    </div>
  );
}