import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { supabase } from '../../services/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import Button from '../../components/common/Button';
import { localToday, formatPeso, calcDiscount } from '../../utils/packageHelpers';



const inputClass =
  'w-full px-3 py-2.5 rounded-lg border border-cloud-200 bg-white text-sm text-ink-primary placeholder-ink-muted focus:outline-none focus:ring-2 focus:ring-sky-primary';



// Full page for creating or editing one promotion (no popup, no long scrolling)
export default function AdminPromotionFormPage() {
  const { id } = useParams();
  const editingId = id || null;

  const navigate = useNavigate();
  const { profile } = useAuth();
  const canManage = ['csr', 'admin'].includes(profile?.role);

  const [form, setForm] = useState({
    name: '',
    discount_type: 'percentage',
    discount_value: '',
    start_date: localToday(),
    end_date: '',
    is_active: true,
  });

  const [allPackages, setAllPackages] = useState([]);
  const [selected, setSelected] = useState(new Set());
  const [originalSelected, setOriginalSelected] = useState(new Set());
  const [pkgSearch, setPkgSearch] = useState('');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');



  useEffect(() => { load(); window.scrollTo(0, 0); }, [editingId]);



  const load = async () => {
    setLoading(true);

    const { data: pkgs } = await supabase
      .from('packages')
      .select('id, title, destination, price_per_pax, is_active')
      .order('title');

    setAllPackages(pkgs || []);

    if (editingId) {
      const [{ data: promo }, { data: links }] = await Promise.all([
        supabase.from('promotions').select('*').eq('id', editingId).maybeSingle(),
        supabase.from('promotion_packages').select('package_id').eq('promotion_id', editingId),
      ]);

      if (!promo) {
        setError('Promotion not found.');
      } else {
        setForm({
          name: promo.name,
          discount_type: promo.discount_type,
          discount_value: String(promo.discount_value),
          start_date: promo.start_date,
          end_date: promo.end_date,
          is_active: promo.is_active,
        });

        const ids = new Set((links || []).map((l) => l.package_id));
        setSelected(ids);
        setOriginalSelected(new Set(ids));
      }
    }

    setLoading(false);
  };



  const set = (field, value) => setForm((f) => ({ ...f, [field]: value }));

  const toggle = (pkgId) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(pkgId)) next.delete(pkgId);
      else next.add(pkgId);
      return next;
    });
  };



  const shownPackages = useMemo(() => {
    const q = pkgSearch.trim().toLowerCase();
    if (!q) return allPackages;

    return allPackages.filter((p) =>
      `${p.title} ${p.destination || ''}`.toLowerCase().includes(q)
    );
  }, [allPackages, pkgSearch]);



  const selectAllShown = () => {
    setSelected((prev) => {
      const next = new Set(prev);
      shownPackages.forEach((p) => next.add(p.id));
      return next;
    });
  };

  const clearAll = () => setSelected(new Set());



  // Example so staff can see what customers will actually save
  const exampleBase = 10000;
  const exampleSaving = calcDiscount(
    { discount_type: form.discount_type, discount_value: form.discount_value || 0 },
    exampleBase
  );



  const validate = () => {
    if (form.name.trim().length < 3) return 'Please enter a promotion name.';

    const value = Number(form.discount_value);
    if (!value || value <= 0) return 'Enter a discount greater than zero.';
    if (form.discount_type === 'percentage' && value > 100) return 'A percentage discount cannot be more than 100%.';

    if (!form.start_date || !form.end_date) return 'Please set the start and end dates.';
    if (form.end_date < form.start_date) return 'The end date cannot be before the start date.';

    return '';
  };



  const handleSave = async () => {
    setError('');

    const problem = validate();
    if (problem) { setError(problem); return; }

    setSaving(true);

    const payload = {
      name: form.name.trim(),
      discount_type: form.discount_type,
      discount_value: Number(form.discount_value),
      start_date: form.start_date,
      end_date: form.end_date,
      is_active: form.is_active,
    };

    let promoId = editingId;

    if (editingId) {
      const { error: upError } = await supabase.from('promotions').update(payload).eq('id', editingId);

      if (upError) { setError(upError.message); setSaving(false); return; }
    } else {
      const { data, error: insError } = await supabase
        .from('promotions')
        .insert({ ...payload, created_by: profile?.id || null })
        .select('id')
        .single();

      if (insError) { setError(insError.message); setSaving(false); return; }

      promoId = data.id;
    }

    // Sync the package list: remove the unticked ones, add the new ones
    const toRemove = [...originalSelected].filter((x) => !selected.has(x));
    const toAdd = [...selected].filter((x) => !originalSelected.has(x));

    if (toRemove.length > 0) {
      const { error: rmError } = await supabase
        .from('promotion_packages')
        .delete()
        .eq('promotion_id', promoId)
        .in('package_id', toRemove);

      if (rmError) { setError(rmError.message); setSaving(false); return; }
    }

    if (toAdd.length > 0) {
      const { error: addError } = await supabase
        .from('promotion_packages')
        .insert(toAdd.map((package_id) => ({ promotion_id: promoId, package_id })));

      if (addError) { setError(addError.message); setSaving(false); return; }
    }

    setSaving(false);
    navigate('/admin/promotions');
  };



  if (loading) {
    return <div className="p-6 text-sm text-ink-secondary">Loading…</div>;
  }

  if (!canManage) {
    return (
      <div className="p-6">
        <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          Only Senior CSR and Admin can create or edit promotions.
        </p>
      </div>
    );
  }



  return (
    <div className="p-6 pb-28 max-w-6xl">

      <Link to="/admin/promotions" className="inline-flex items-center gap-1.5 text-sm text-ink-secondary hover:text-sky-primary mb-3">
        <ArrowLeft className="w-4 h-4" /> Promotions
      </Link>

      <h1 className="text-2xl font-bold text-navy-main mb-6">{editingId ? 'Edit promotion' : 'New promotion'}</h1>



      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">

        {/* ---------- Left: the discount ---------- */}
        <section className="bg-white border border-cloud-200 rounded-2xl p-5 sm:p-6 space-y-4">

          <h2 className="text-lg font-bold text-navy-main">Discount details</h2>

          <div>
            <label className="text-xs font-semibold text-ink-secondary block mb-1">Promotion name *</label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => set('name', e.target.value)}
              placeholder="e.g. Summer Sale"
              className={inputClass}
            />
          </div>



          <div className="grid grid-cols-2 gap-3">

            <div>
              <label className="text-xs font-semibold text-ink-secondary block mb-1">Type *</label>
              <select value={form.discount_type} onChange={(e) => set('discount_type', e.target.value)} className={inputClass}>
                <option value="percentage">Percentage (%)</option>
                <option value="fixed">Fixed amount (₱)</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-ink-secondary block mb-1">
                {form.discount_type === 'percentage' ? 'Percent off *' : 'Peso amount off *'}
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={form.discount_value}
                onChange={(e) => set('discount_value', e.target.value)}
                placeholder={form.discount_type === 'percentage' ? '10' : '500'}
                className={inputClass}
              />
            </div>

          </div>



          <div className="grid grid-cols-2 gap-3">

            <div>
              <label className="text-xs font-semibold text-ink-secondary block mb-1">Starts *</label>
              <input type="date" value={form.start_date} onChange={(e) => set('start_date', e.target.value)} className={inputClass} />
            </div>

            <div>
              <label className="text-xs font-semibold text-ink-secondary block mb-1">Ends *</label>
              <input type="date" min={form.start_date} value={form.end_date} onChange={(e) => set('end_date', e.target.value)} className={inputClass} />
            </div>

          </div>



          <label className="flex items-center gap-2 text-sm text-ink-primary cursor-pointer">
            <input type="checkbox" checked={form.is_active} onChange={(e) => set('is_active', e.target.checked)} className="w-4 h-4 accent-sky-primary" />
            Promotion is switched on
          </label>



          <p className="text-xs text-ink-muted bg-cloud-50 border border-cyan-pale rounded-lg px-3 py-2">
            Example: on a {formatPeso(exampleBase)} booking, customers save {formatPeso(exampleSaving)}.
            The discount can never be more than the booking subtotal.
          </p>

        </section>



        {/* ---------- Right: which packages ---------- */}
        <section className="bg-white border border-cloud-200 rounded-2xl p-5 sm:p-6">

          <div className="flex items-center justify-between gap-3 mb-3">
            <h2 className="text-lg font-bold text-navy-main">Applies to packages</h2>
            <span className="text-xs font-semibold text-sky-deep bg-cyan-pale rounded-full px-2.5 py-1">{selected.size} selected</span>
          </div>

          <input
            type="text"
            value={pkgSearch}
            onChange={(e) => setPkgSearch(e.target.value)}
            placeholder="Search packages"
            className={`${inputClass} mb-3`}
          />

          <div className="flex gap-3 text-xs font-semibold mb-2">
            <button type="button" onClick={selectAllShown} className="text-sky-primary hover:underline">Select all shown</button>
            <button type="button" onClick={clearAll} className="text-brand-red hover:underline">Clear all</button>
          </div>

          <div className="max-h-[52vh] overflow-y-auto border border-cloud-200 rounded-xl divide-y divide-cloud-100">

            {shownPackages.length === 0 ? (
              <p className="p-4 text-sm text-ink-muted">No packages found.</p>
            ) : (
              shownPackages.map((p) => (
                <label key={p.id} className="flex items-start gap-3 px-3 py-2.5 cursor-pointer hover:bg-cloud-50">
                  <input
                    type="checkbox"
                    checked={selected.has(p.id)}
                    onChange={() => toggle(p.id)}
                    className="w-4 h-4 mt-1 accent-sky-primary"
                  />

                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-ink-primary truncate">{p.title}</span>
                    <span className="block text-xs text-ink-muted">
                      {p.destination} · {formatPeso(p.price_per_pax)}{p.is_active ? '' : ' · paused'}
                    </span>
                  </span>
                </label>
              ))
            )}

          </div>

        </section>

      </div>



      {/* Save bar: always visible */}
      <div className="fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-cloud-200 px-4 py-3">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">

          <div className="min-w-0 flex-1">
            {error && <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">{error}</p>}
          </div>

          <div className="flex gap-2">
            <Button variant="neutral" onClick={() => navigate('/admin/promotions')}>Cancel</Button>
            <Button loading={saving} onClick={handleSave}>{editingId ? 'Save changes' : 'Create promotion'}</Button>
          </div>

        </div>
      </div>

    </div>
  );
}