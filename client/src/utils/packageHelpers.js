import { supabase } from '../services/supabaseClient';
import { PROMOTIONS_ENABLED } from './features';



// Small shared helpers for package / booking screens.



export function formatPeso(value) {
  return `₱${Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}



// Today's date in the user's own timezone, as YYYY-MM-DD
export function localToday() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().split('T')[0];
}



// 'YYYY-MM-DD' -> 'Mon, Dec 15, 2026' (no timezone shifting)
export function formatDate(dateStr) {
  if (!dateStr) return '';
  const [y, m, d] = String(dateStr).split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return new Date(y, m - 1, d).toLocaleDateString('en-PH', {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}



// packages.images can be ["https://..."] or [{ url: "https://..." }]
export function getImages(pkg) {
  if (!pkg || !Array.isArray(pkg.images)) return [];

  return pkg.images
    .map((img) => (typeof img === 'string' ? img : img?.url))
    .filter(Boolean);
}



// Same rule the database uses: percentage of subtotal, or a fixed amount, never more than the subtotal
export function calcDiscount(promo, subtotal) {
  if (!promo) return 0;

  const raw =
    promo.discount_type === 'percentage'
      ? (subtotal * Number(promo.discount_value)) / 100
      : Number(promo.discount_value);

  return Math.min(Math.round(raw * 100) / 100, subtotal);
}



export function promoLabel(promo) {
  if (!promo) return '';

  return promo.discount_type === 'percentage'
    ? `${promo.name} (${Number(promo.discount_value)}% off)`
    : `${promo.name} (${formatPeso(promo.discount_value)} off)`;
}



export function promoBadge(promo) {
  if (!promo) return '';

  return promo.discount_type === 'percentage'
    ? `${Number(promo.discount_value)}% off`
    : `${formatPeso(promo.discount_value)} off`;
}



// Active promotions that apply to one package (today is inside the promo dates)
export async function fetchPackagePromotions(packageId) {
  if (!PROMOTIONS_ENABLED) return [];

  const { data } = await supabase
    .from('promotion_packages')
    .select('promotions(id, name, discount_type, discount_value, start_date, end_date, is_active)')
    .eq('package_id', packageId);

  const today = localToday();

  return (data || [])
    .map((row) => row.promotions)
    .filter((p) => p && p.is_active && p.start_date <= today && p.end_date >= today);
}



// "Recently viewed" is remembered in this browser only
const RECENT_KEY = 'skysurfers_recent_packages';



export function getRecentIds() {
  try {
    const raw = window.localStorage.getItem(RECENT_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}



export function rememberViewed(id) {
  try {
    const next = [id, ...getRecentIds().filter((x) => x !== id)].slice(0, 8);
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // storage can be blocked, the page works without it
  }
}