import { supabaseAdmin } from '../config/supabase.js';


// Replaces the teammate's hardcoded MOCK_PACKAGES with the REAL packages
// table. Only published + active packages that still have slots are
// returned, so the AI never recommends something a customer can't book.
export async function getAvailablePackages() {
  const { data, error } = await supabaseAdmin
    .from('packages')
    .select('id, title, destination, category, price_per_pax, duration_days, best_travel_months, description, slots_remaining')
    .eq('status', 'published')
    .eq('is_active', true);

  if (error) throw new Error(`Could not load packages: ${error.message}`);

  return (data || [])
    .filter((p) => p.slots_remaining === null || p.slots_remaining > 0)
    .map((p) => ({
      id: p.id,
      name: p.title,
      destination: p.destination,
      category: p.category,
      duration: `${p.duration_days} days`,
      price: Number(p.price_per_pax),
      best_travel_months: p.best_travel_months || undefined,
      description: p.description ? p.description.slice(0, 300) : undefined,
    }));
}


// The AI doesn't need internal database IDs — strip them before sending.
export function forAi(catalog) {
  return catalog.map(({ id, ...rest }) => rest);
}
