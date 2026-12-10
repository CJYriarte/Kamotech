import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Send } from 'lucide-react';
import { apiRequest } from '../../services/apiClient';
import { supabase } from '../../services/supabaseClient';
import PackageCard from '../../components/customer/PackageCard';
import bgTripMatcher from '../../assets/branding/bg-packages.png';


const EXAMPLE_PROMPTS = [
  'Beach vacation for 5 days',
  'Family trip to Japan in December',
  'Budget trip under ₱20k',
  'Romantic getaway for couples',
  'Adventure in the mountains',
  'City tour in Europe',
];


export default function TripMatcherPage() {
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [matches, setMatches] = useState(null);
  const [error, setError] = useState('');

  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!prompt.trim() || loading) return;

    setLoading(true);
    setError('');
    setMatches(null);

    try {
      // Step 1: ask the AI which packages fit this description.
      const { matches: aiMatches } = await apiRequest('/match', {
        method: 'POST',
        body: JSON.stringify({ prompt }),
      });

      if (!aiMatches || aiMatches.length === 0) {
        setMatches([]);
        setLoading(false);
        return;
      }

      // Step 2: pull the REAL, full package rows for those matches, so the
      // results use the same tested cards/modal/booking flow as Explore —
      // the AI only ever picks WHICH packages fit, never invents details.
      const ids = aiMatches.map((m) => m.id);
      const { data: fullPackages, error: dbError } = await supabase
        .from('packages')
        .select('*')
        .in('id', ids);

      if (dbError) throw new Error(dbError.message);

      const withReasons = (fullPackages || []).map((pkg) => ({
        ...pkg,
        _matchReason: aiMatches.find((m) => m.id === pkg.id)?.reason,
      }));

      setMatches(withReasons);
    } catch (err) {
      setError(err.message || 'Something went wrong finding matches.');
    } finally {
      setLoading(false);
    }
  };

  const openPackage = (pkg) => navigate(`/packages/${pkg.id}`);

  return (
    <div className="matcher-page min-h-screen bg-cover bg-center relative" style={{ backgroundImage: `url(${bgTripMatcher})` }}>
      <div className="absolute inset-0 bg-gradient-to-r from-white/95 via-white/80 to-white/20" />

      <div className="relative z-10">

        <section className="max-w-3xl mx-auto px-4 pt-10 md:pt-20 pb-10 text-center">

          <h1 className="editorial-title mb-4">
            Find my trip
          </h1>

          <p className="text-ink-secondary max-w-xl mx-auto mb-6">
            Tell SkyBot where you want to go, when you can travel and how much you want to spend.
          </p>

          <form onSubmit={handleSubmit} className="relative max-w-2xl mx-auto mb-6">
            <input
              type="text"
              aria-label="Describe your trip" value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Where would you like to go?"
              disabled={loading}
              className="w-full pl-6 pr-14 py-4 rounded-full bg-white border border-cyan-pale text-navy-main placeholder-ink-muted focus:outline-none focus:ring-2 focus:ring-sky-primary shadow-soft text-sm disabled:opacity-60"
            />

            <button
              aria-label="Find matching packages" type="submit"
              disabled={loading}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-sky-primary hover:bg-sky-deep text-white transition-colors disabled:opacity-60"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>

          <div className="flex flex-wrap justify-center gap-2 max-w-xl mx-auto">
            {EXAMPLE_PROMPTS.map((example) => (
              <button
                key={example}
                onClick={() => setPrompt(example)}
                disabled={loading}
                className="px-4 py-2 rounded-full bg-white border border-cyan-pale text-xs text-ink-secondary hover:border-sky-primary hover:text-navy-main transition-colors shadow-soft disabled:opacity-60"
              >
                {example}
              </button>
            ))}
          </div>

        </section>

        <section className="max-w-6xl mx-auto px-4 pb-20">

          {loading && (
            <p className="text-center text-ink-secondary text-sm">Finding packages…</p>
          )}

          {error && (
            <p role="alert" className="text-center text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-4 py-3 max-w-md mx-auto text-sm">
              {error}
            </p>
          )}

          {matches && !loading && (
            <>
              <p className="text-ink-secondary text-sm mb-4 text-center">
                {matches.length === 0
                  ? 'No close matches yet — try a different description, or browse all packages.'
                  : `Found ${matches.length} match${matches.length === 1 ? '' : 'es'} for "${prompt}"`}
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {matches.map((pkg) => (
                  <div key={pkg.id} className="space-y-2">
                    <PackageCard pkg={pkg} onSelect={openPackage} onToggleFavorite={() => {}} isFavorite={false} />
                    {pkg._matchReason && (
                      <div className="bg-white/90 border border-cyan-pale rounded-lg px-3 py-2 text-xs text-ink-secondary shadow-soft">
                        <span className="text-sky-primary font-semibold">Why this fits:</span> {pkg._matchReason}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}

        </section>

      </div>

    </div>
  );
}