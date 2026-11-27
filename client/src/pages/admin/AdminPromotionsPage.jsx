import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Tag, Calendar, Package as PackageIcon, Plus } from 'lucide-react';
import { supabase } from '../../services/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import Button from '../../components/common/Button';
import { promoBadge, formatDate, localToday } from '../../utils/packageHelpers';



// Scheduled = not started yet, Active = running today, Expired = past end date, Paused = switched off
export function promoStatus(promo) {
  const today = localToday();

  if (!promo.is_active) return 'paused';
  if (promo.start_date > today) return 'scheduled';
  if (promo.end_date < today) return 'expired';
  return 'active';
}



const STATUS_STYLE = {
  active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  scheduled: 'bg-sky-50 text-sky-700 border-sky-200',
  expired: 'bg-cloud-100 text-ink-muted border-cloud-200',
  paused: 'bg-amber-50 text-amber-700 border-amber-200',
};



const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'active', label: 'Active' },
  { key: 'scheduled', label: 'Scheduled' },
  { key: 'paused', label: 'Paused' },
  { key: 'expired', label: 'Expired' },
];



export default function AdminPromotionsPage() {
  const { profile } = useAuth();
  const canManage = ['csr', 'admin'].includes(profile?.role);

  const [promos, setPromos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [busy, setBusy] = useState(false);



  const load = async () => {
    setLoading(true);

    const { data, error: loadError } = await supabase
      .from('promotions')
      .select('*, promotion_packages(package_id, packages(title))')
      .order('created_at', { ascending: false });

    if (loadError) setError(loadError.message);
    else setPromos(data || []);

    setLoading(false);
  };

  useEffect(() => { load(); }, []);



  const counts = useMemo(() => {
    const c = { all: promos.length, active: 0, scheduled: 0, paused: 0, expired: 0 };
    promos.forEach((p) => { c[promoStatus(p)] += 1; });
    return c;
  }, [promos]);



  const visible = promos.filter((p) => {
    if (filter !== 'all' && promoStatus(p) !== filter) return false;
    if (search.trim() && !p.name.toLowerCase().includes(search.trim().toLowerCase())) return false;
    return true;
  });



  const togglePause = async (promo) => {
    setError('');

    const { error: upError } = await supabase
      .from('promotions')
      .update({ is_active: !promo.is_active })
      .eq('id', promo.id);

    if (upError) setError(upError.message);
    else load();
  };



  const confirmDelete = async () => {
    setBusy(true);
    setError('');

    const { data, error: delError } = await supabase
      .from('promotions')
      .delete()
      .eq('id', deleteTarget.id)
      .select('id');

    setBusy(false);

    if (delError) { setError(delError.message); return; }

    // Row-level security blocks silently: no error, no rows
    if (!data || data.length === 0) {
      setError('Nothing was deleted. Your role may not be allowed to delete promotions.');
      setDeleteTarget(null);
      return;
    }

    setDeleteTarget(null);
    load();
  };



  return (
    <div className="p-6 space-y-6">

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-main">Promotions</h1>
          <p className="text-ink-secondary text-sm">Discounts customers can use at checkout. Each promotion applies to the packages you choose.</p>
        </div>

        {canManage && (
          <Link to="/admin/promotions/new" className="inline-flex items-center gap-1.5 bg-sky-primary hover:bg-sky-deep text-white text-sm font-semibold px-4 py-2 rounded-lg shadow-soft transition-colors">
            <Plus className="w-4 h-4" /> New promotion
          </Link>
        )}
      </div>



      {!canManage && (
        <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          Your role has view-only access. Only Senior CSR and Admin can create or edit promotions.
        </p>
      )}

      {error && <p className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">{error}</p>}



      <div className="flex flex-wrap items-center gap-3">

        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search promotions"
          className="w-full sm:w-64 px-3 py-2 rounded-lg border border-cloud-200 bg-white text-sm text-ink-primary placeholder-ink-muted focus:outline-none focus:ring-2 focus:ring-sky-primary"
        />

        <div className="flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                filter === f.key
                  ? 'bg-sky-primary text-white border-sky-primary'
                  : 'bg-white text-ink-secondary border-cloud-200 hover:border-sky-primary'
              }`}
            >
              {f.label} ({counts[f.key]})
            </button>
          ))}
        </div>

      </div>



      {loading ? (
        <p className="text-sm text-ink-secondary">Loading promotions…</p>
      ) : visible.length === 0 ? (
        <div className="bg-white border border-cloud-200 rounded-2xl p-10 text-center">
          <Tag className="w-8 h-8 text-ink-muted mx-auto mb-3" />
          <p className="font-semibold text-ink-primary">{promos.length === 0 ? 'No promotions yet' : 'No promotions match your filter'}</p>
          {promos.length === 0 && canManage && (
            <Link to="/admin/promotions/new" className="inline-block mt-4 text-sm font-semibold text-sky-primary hover:underline">Create the first promotion</Link>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

          {visible.map((promo) => {
            const status = promoStatus(promo);
            const titles = (promo.promotion_packages || []).map((r) => r.packages?.title).filter(Boolean);

            return (
              <div key={promo.id} className="bg-white border border-cloud-200 rounded-2xl p-5 shadow-soft">

                <div className="flex items-start justify-between gap-3">

                  <div className="min-w-0">
                    <h2 className="font-bold text-ink-primary leading-snug truncate">{promo.name}</h2>
                    <p className="text-2xl font-black text-sky-deep mt-1">{promoBadge(promo)}</p>
                  </div>

                  <span className={`shrink-0 text-xs font-semibold px-2.5 py-1 rounded-full border capitalize ${STATUS_STYLE[status]}`}>
                    {status}
                  </span>

                </div>



                <div className="mt-3 space-y-1.5 text-sm text-ink-secondary">
                  <p className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-ink-muted" />
                    {formatDate(promo.start_date)} → {formatDate(promo.end_date)}
                  </p>

                  <p className="flex items-start gap-2">
                    <PackageIcon className="w-4 h-4 text-ink-muted mt-0.5 shrink-0" />
                    <span className="line-clamp-2">
                      {titles.length === 0 ? 'No packages selected (customers will not see this)' : titles.join(', ')}
                    </span>
                  </p>
                </div>



                {canManage && (
                  <div className="mt-4 pt-3 border-t border-cloud-200 flex flex-wrap items-center gap-2">
                    <Link to={`/admin/promotions/${promo.id}/edit`} className="text-sm font-semibold text-sky-primary hover:underline mr-2">Edit</Link>

                    <Button size="sm" variant="neutral" onClick={() => togglePause(promo)}>
                      {promo.is_active ? 'Pause' : 'Resume'}
                    </Button>

                    <Button size="sm" variant="dangerOutline" onClick={() => setDeleteTarget(promo)}>Delete</Button>
                  </div>
                )}

              </div>
            );
          })}

        </div>
      )}



      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-main/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-softLg">

            <h2 className="text-lg font-bold text-navy-main">Delete "{deleteTarget.name}"?</h2>

            <p className="text-sm text-ink-secondary mt-2">
              Customers will no longer see it. Bookings that already used it keep their discount.
              If you only want to stop it for now, use Pause instead.
            </p>

            <div className="flex justify-end gap-2 mt-5">
              <Button variant="neutral" onClick={() => setDeleteTarget(null)}>Cancel</Button>
              <Button variant="danger" loading={busy} onClick={confirmDelete}>Delete promotion</Button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}