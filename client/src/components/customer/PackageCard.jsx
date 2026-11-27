import React from 'react';
import { Heart, MapPin } from 'lucide-react';
import { getImages } from '../../utils/packageHelpers';
import { useCurrency } from '../../context/CurrencyContext';



// Klook-style card: big rounded photo, small meta line, 2-line title, bold "From" price.
// The card fills the width of whatever holds it, so rows and grids both work.
export default function PackageCard({ pkg, onSelect, onToggleFavorite, isFavorite }) {

  const { money } = useCurrency();

  const cover = getImages(pkg)[0];

  const hasSlots = pkg.slots_remaining !== null && pkg.slots_remaining !== undefined;
  const soldOut = hasSlots && pkg.slots_remaining <= 0;
  const lowSlots = hasSlots && pkg.slots_remaining > 0 && pkg.slots_remaining <= 5;

  const daysLeft = pkg.expires_at
    ? Math.ceil((new Date(pkg.expires_at).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
    : null;

  const closingSoon = daysLeft !== null && daysLeft > 0 && daysLeft <= 7;



  return (
    <div onClick={() => onSelect(pkg)} className={`group cursor-pointer ${soldOut ? 'opacity-60' : ''}`}>

      <div className="relative aspect-[4/3] rounded-xl overflow-hidden bg-cloud-100">

        {cover ? (
          <img
            src={cover}
            alt={pkg.title}
            className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-sky-primary/25 via-cloud-100 to-cyan-pale flex flex-col items-center justify-center text-ink-muted">
            <MapPin className="w-6 h-6 mb-1" />
            <span className="text-xs font-medium px-2 text-center">{pkg.destination}</span>
          </div>
        )}

        <button
          onClick={(e) => { e.stopPropagation(); onToggleFavorite(pkg.id); }}
          className="absolute top-2 right-2 p-1.5 rounded-full bg-black/30 hover:bg-black/50 text-white transition-colors"
          aria-label="Save to wishlist"
        >
          <Heart className={`w-4 h-4 ${isFavorite ? 'fill-brand-red text-brand-red' : ''}`} />
        </button>

        {soldOut ? (
          <span className="absolute bottom-2 left-2 bg-ink-primary/90 text-white text-[11px] px-2 py-0.5 rounded font-bold">Sold out</span>
        ) : lowSlots ? (
          <span className="absolute bottom-2 left-2 bg-gold text-ink-primary text-[11px] px-2 py-0.5 rounded font-bold">
            Only {pkg.slots_remaining} left
          </span>
        ) : closingSoon ? (
          <span className="absolute bottom-2 left-2 bg-brand-red text-white text-[11px] px-2 py-0.5 rounded font-bold">
            Closes in {daysLeft}d
          </span>
        ) : null}

      </div>



      <div className="pt-2.5">

        <p className="text-xs text-ink-muted capitalize truncate">
          {pkg.category} · {pkg.destination}
        </p>

        <h3 className="text-sm font-semibold text-ink-primary leading-snug line-clamp-2 mt-0.5 min-h-[2.5rem] group-hover:text-sky-primary transition-colors">
          {pkg.title}
        </h3>

        <p className="text-xs text-ink-muted mt-1">
          {pkg.duration_days} day{pkg.duration_days === 1 ? '' : 's'}
          {pkg.best_travel_months ? ` · ${pkg.best_travel_months}` : ''}
        </p>

        <p className="mt-2">
          <span className="text-xs text-ink-muted">From </span>
          <span className="text-base font-bold text-ink-primary">{money(pkg.price_per_pax)}</span>
          <span className="text-xs text-ink-muted"> / pax</span>
        </p>

      </div>

    </div>
  );
}