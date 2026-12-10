import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Sparkles, ImagePlus, Trash2, Plus, Check } from 'lucide-react';
import { supabase } from '../../services/supabaseClient';
import { apiRequest } from '../../services/apiClient';
import { useAuth } from '../../context/AuthContext';
import Button from '../../components/common/Button';
import { safeMessage } from '../../utils/safeError';



const CATEGORIES = ['domestic', 'international', 'cruise', 'educational'];
/*
  CHANGED (package type): the choices in the form.
  An empty key means a normal package, and it is saved as null.
*/
const PACKAGE_TYPES = [
  { key: '', label: 'None (normal package)' },
  { key: 'group_departure', label: 'Group Departure' },
  { key: 'land_arrangement', label: 'Land Arrangement' },
];

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_AI_IMAGE_BYTES = 8 * 1024 * 1024;

const TABS = [
  { key: 'basics', label: 'Basics' },
  { key: 'story', label: 'Description & itinerary' },
  { key: 'inclusions', label: 'Inclusions' },
  { key: 'photos', label: 'Photos' },
  { key: 'dates', label: 'Dates & slots' },
  { key: 'review', label: 'Review' },
];

const EMPTY_FORM = {
  title: '', destination: '', category: 'domestic',
  travel_scope: 'local',
  package_type: '',
  price_per_pax: '', duration_days: '',
  best_travel_months: '', expires_at: '',
  description: '', itinerary: '',
  inclusions: '', exclusions: '',
  total_slots: '', slots_remaining: '',
  is_active: true,
};

const inputClass =
  'w-full px-3 py-2.5 rounded-lg border border-cloud-200 bg-white text-sm text-ink-primary placeholder-ink-muted focus:outline-none focus:ring-2 focus:ring-sky-primary';



const toLines = (text) => text.split('\n').map((s) => s.trim()).filter(Boolean);



/*
  CHANGED: safe messages for saving. The user never sees database details
  (table names or rule names). We only look at the raw text inside this function.
*/
const saveMessage = (err) => {
  const text = typeof err?.message === 'string' ? err.message : '';

  if (err?.code === '23514' && text.includes('slots')) {
    return 'Slots remaining cannot be more than the total slots.';
  }

  return safeMessage(err, 'The package could not be saved. Please try again.');
};

const departureMessage = (err) => {
  if (err?.code === '23505') return 'Two departures have the same date.';

  return safeMessage(err, 'A departure date could not be saved.');
};

const imageUrl = (img) => (typeof img === 'string' ? img : img?.url);

const fileToBase64 = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });



function Field({ label, hint, required, children, htmlFor }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="text-xs font-semibold text-ink-secondary block mb-1">
        {label}{required && <span className="text-rose-500"> *</span>}
      </label>
      {children}
      {hint && <p className="text-xs text-ink-muted mt-1">{hint}</p>}
    </div>
  );
}



export default function AdminPackageFormPage() {
  const { id } = useParams();
  const editingId = id || null;
  const navigate = useNavigate();
  const { profile } = useAuth();
  const canManage = ['csr', 'admin'].includes(profile?.role);

  const [tab, setTab] = useState('basics');
  const [form, setForm] = useState(EMPTY_FORM);
  const [images, setImages] = useState([]);
  const [departures, setDepartures] = useState([]);
  const [removedDepartureIds, setRemovedDepartureIds] = useState([]);
  const [folderId] = useState(() => editingId || (crypto.randomUUID ? crypto.randomUUID() : String(Date.now())));

  const [loading, setLoading] = useState(Boolean(editingId));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [aiPolishing, setAiPolishing] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [extractNote, setExtractNote] = useState('');
  const [currentStatus, setCurrentStatus] = useState('draft');

  const aiFileRef = useRef(null);
  const photoFileRef = useRef(null);



  useEffect(() => {
    if (!editingId) return;
    loadPackage();
  }, [editingId]);



  const loadPackage = async () => {
    setLoading(true);

    const [{ data: pkg, error: pkgError }, { data: deps }] = await Promise.all([
      supabase.from('packages').select('*').eq('id', editingId).maybeSingle(),
      supabase.from('package_departures').select('*').eq('package_id', editingId).order('departure_date'),
    ]);

    if (pkgError || !pkg) {
      setError(pkgError ? safeMessage(pkgError, 'The package could not be loaded.') : 'Package not found.');
      setLoading(false);
      return;
    }

    setForm({
      title: pkg.title || '',
      destination: pkg.destination || '',
      category: pkg.category || 'domestic',
      // Saan pupunta ang trip? (kung wala pa ang value, sundan ang category)
      travel_scope: pkg.travel_scope || (pkg.category === 'international' ? 'international' : 'local'),
      package_type: pkg.package_type || '',
      price_per_pax: pkg.price_per_pax ?? '',
      duration_days: pkg.duration_days ?? '',
      best_travel_months: pkg.best_travel_months || '',
      expires_at: pkg.expires_at ? String(pkg.expires_at).slice(0, 10) : '',
      description: pkg.description || '',
      itinerary: (pkg.itinerary || []).join('\n'),
      inclusions: (pkg.inclusions || []).join('\n'),
      exclusions: (pkg.exclusions || []).join('\n'),
      total_slots: pkg.total_slots ?? '',
      slots_remaining: pkg.slots_remaining ?? '',
      is_active: pkg.is_active,
    });

    setImages((Array.isArray(pkg.images) ? pkg.images : []).map(imageUrl).filter(Boolean));
    /* CHANGED: every date shows a price. A date with no price of its own shows the package price. */
    setDepartures((deps || []).map((d) => ({
      ...d,
      existing: true,
      originalTotal: d.total_slots,
      price_per_pax: d.price_per_pax ?? pkg.price_per_pax ?? '',
    })));
    setCurrentStatus(pkg.status || 'draft');
    setLoading(false);
  };



  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((prev) => ({ ...prev, [name]: type === 'checkbox' ? checked : value }));
  };



  // ---------- AI helpers (same server routes as before) ----------

  const handleAiPolish = async () => {
    if (!form.description.trim()) {
      setError('Type a rough description first, then click AI Polish.');
      return;
    }

    setError('');
    setAiPolishing(true);

    try {
      const result = await apiRequest('/ai/polish', {
        method: 'POST',
        body: JSON.stringify({
          title: form.title,
          destination: form.destination,
          category: form.category,
          duration_days: form.duration_days,
          description: form.description,
        }),
      });

      setForm((prev) => ({
        ...prev,
        description: result.polished_description || prev.description,
        itinerary:
          Array.isArray(result.suggested_itinerary) && result.suggested_itinerary.length > 0
            ? result.suggested_itinerary.join('\n')
            : prev.itinerary,
      }));
    } catch (err) {
      setError(err.message || 'AI Polish failed. You can still edit the description manually.');
    } finally {
      setAiPolishing(false);
    }
  };



  const handleAiImage = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > MAX_AI_IMAGE_BYTES) {
      setError('Image is too large (max 8MB).');
      return;
    }

    setError('');
    setExtractNote('');
    setExtracting(true);

    try {
      const imageBase64 = await fileToBase64(file);
      const extracted = await apiRequest('/ai/polish/extract-from-image', {
        method: 'POST',
        body: JSON.stringify({ imageBase64, mimeType: file.type }),
      });

      setForm((prev) => ({
        ...prev,
        title: extracted.title ?? prev.title,
        destination: extracted.destination ?? prev.destination,
        category: CATEGORIES.includes(extracted.category) ? extracted.category : prev.category,
        travel_scope: extracted.category === 'international' ? 'international' : prev.travel_scope,
        price_per_pax: extracted.price_per_pax ?? prev.price_per_pax,
        duration_days: extracted.duration_days ?? prev.duration_days,
        description: extracted.description ?? prev.description,
        best_travel_months: extracted.best_travel_months ?? prev.best_travel_months,
        itinerary:
          Array.isArray(extracted.itinerary) && extracted.itinerary.length > 0
            ? extracted.itinerary.join('\n')
            : prev.itinerary,
      }));

      if (extracted.notes) setExtractNote(extracted.notes);
    } catch (err) {
      setError(err.message || 'Could not read that image. Try a clearer photo, or fill the form manually.');
    } finally {
      setExtracting(false);
    }
  };



  // ---------- Photos ----------

  const handlePhotos = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    setError('');
    setUploading(true);

    const uploaded = [];

    for (const file of files) {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        setError('Only JPG, PNG or WEBP photos are allowed.');
        continue;
      }

      if (file.size > MAX_IMAGE_BYTES) {
        setError(`"${file.name}" is larger than 5 MB.`);
        continue;
      }

      const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
      const path = `${folderId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from('package-images')
        .upload(path, file, { contentType: file.type });

      if (uploadError) {
        setError('The photo could not be uploaded. Please try again.');
        continue;
      }

      const { data } = supabase.storage.from('package-images').getPublicUrl(path);
      uploaded.push(data.publicUrl);
    }

    if (uploaded.length > 0) setImages((prev) => [...prev, ...uploaded]);
    setUploading(false);
  };



  const removeImage = (url) => setImages((prev) => prev.filter((u) => u !== url));

  const makeCover = (url) => setImages((prev) => [url, ...prev.filter((u) => u !== url)]);



  // ---------- Departures ----------

  const addDeparture = () =>
    /* CHANGED: a new date starts with the package price. The admin can change it. */
    setDepartures((prev) => [...prev, {
      tempId: Date.now() + Math.random(),
      departure_date: '',
      total_slots: '',
      slots_remaining: '',
      price_per_pax: form.price_per_pax,
      existing: false,
    }]);

  const updateDeparture = (index, patch) =>
    setDepartures((prev) => prev.map((d, i) => (i === index ? { ...d, ...patch } : d)));

  const removeDeparture = (index) => {
    const target = departures[index];
    if (target.existing) setRemovedDepartureIds((prev) => [...prev, target.id]);
    setDepartures((prev) => prev.filter((_, i) => i !== index));
  };



  // ---------- Checks ----------

  // Returns { tab, message } for the first problem, or null.
  const findProblem = () => {
    if (!form.title.trim()) return { tab: 'basics', message: 'Please enter the package name.' };
    if (!form.destination.trim()) return { tab: 'basics', message: 'Please enter the destination.' };
    if (form.price_per_pax === '' || Number(form.price_per_pax) < 0) return { tab: 'basics', message: 'Please enter the price per person.' };
    if (!form.duration_days || Number(form.duration_days) < 1) return { tab: 'basics', message: 'Please enter the number of days.' };

    for (const d of departures) {
      if (!d.departure_date) return { tab: 'dates', message: 'Every departure needs a date.' };
      if (d.total_slots === '' || Number(d.total_slots) < 0) return { tab: 'dates', message: 'Every departure needs its number of slots.' };

      /* CHANGED: every date needs its price */
      if (d.price_per_pax === '' || d.price_per_pax === null || d.price_per_pax === undefined || Number(d.price_per_pax) < 0) {
        return { tab: 'dates', message: 'Every departure needs its price.' };
      }
    }

    const dates = departures.map((d) => d.departure_date);
    if (new Set(dates).size !== dates.length) return { tab: 'dates', message: 'Two departures have the same date.' };

    /* CHANGED: package-level slots are only used when there are no dates. They must make sense. */
    if (
      departures.length === 0 &&
      form.total_slots !== '' &&
      form.slots_remaining !== '' &&
      Number(form.slots_remaining) > Number(form.total_slots)
    ) {
      return { tab: 'dates', message: 'Slots remaining cannot be more than the total slots.' };
    }

    return null;
  };



  const buildPayload = (status) => {
    const total = form.total_slots === '' ? null : Number(form.total_slots);

    const payload = {
      title: form.title.trim(),
      destination: form.destination.trim(),
      category: form.category,
      travel_scope: form.travel_scope,
      /* CHANGED: only the two known types are saved. Anything else becomes null (normal package). */
      package_type: PACKAGE_TYPES.some((t) => t.key !== '' && t.key === form.package_type) ? form.package_type : null,
      price_per_pax: Number(form.price_per_pax),
      duration_days: Number(form.duration_days),
      description: form.description,
      best_travel_months: form.best_travel_months,
      expires_at: form.expires_at || null,
      itinerary: toLines(form.itinerary),
      inclusions: toLines(form.inclusions),
      exclusions: toLines(form.exclusions),
      images,
      is_active: status === 'published' ? true : form.is_active,
      status,
    };

    /*
      CHANGED: when the package has departure dates, every date has its own slots.
      So the package-level slots are not sent, and the saved values stay as they are.
    */
    if (departures.length === 0) {
      payload.total_slots = total;
      payload.slots_remaining = form.slots_remaining === '' ? total : Number(form.slots_remaining);
    }

    return payload;
  };



  const save = async (status) => {
    const problem = findProblem();

    if (problem) {
      setTab(problem.tab);
      setError(problem.message);
      return;
    }

    setSaving(true);
    setError('');

    const payload = buildPayload(status);
    let packageId = editingId;

    if (editingId) {
      const { error: updateError } = await supabase.from('packages').update(payload).eq('id', editingId);

      if (updateError) {
        setSaving(false);
        setError(saveMessage(updateError));
        return;
      }
    } else {
      const { data, error: insertError } = await supabase.from('packages').insert(payload).select('id').single();

      if (insertError) {
        setSaving(false);
        setError(saveMessage(insertError));
        return;
      }

      packageId = data.id;
    }



    // Departures: delete removed, update changed, insert new
    const departureErrors = [];

    for (const removedId of removedDepartureIds) {
      const { error: delError } = await supabase.from('package_departures').delete().eq('id', removedId);
      if (delError) departureErrors.push('A departure date could not be removed.');
    }

    for (const d of departures) {
      const total = Number(d.total_slots);

      if (d.existing) {
        const diff = total - Number(d.originalTotal);
        const remaining = Math.max(Number(d.slots_remaining) + diff, 0);

        if (diff !== 0 || d.departure_date) {
          const { error: depError } = await supabase
            .from('package_departures')
            .update({
              departure_date: d.departure_date,
              total_slots: total,
              slots_remaining: Math.min(remaining, total),
              price_per_pax: Number(d.price_per_pax),
            })
            .eq('id', d.id);

          if (depError) departureErrors.push(departureMessage(depError));
        }
      } else {
        const { error: depError } = await supabase.from('package_departures').insert({
          package_id: packageId,
          departure_date: d.departure_date,
          total_slots: total,
          slots_remaining: total,
          price_per_pax: Number(d.price_per_pax),
        });

        if (depError) departureErrors.push(departureMessage(depError));
      }
    }

    setSaving(false);

    if (departureErrors.length > 0) {
      setError(`The package was saved, but some dates were not: ${departureErrors[0]}`);
      if (!editingId) navigate(`/admin/packages/${packageId}/edit`, { replace: true });
      return;
    }

    navigate('/admin/packages');
  };



  const goNext = () => {
    const index = TABS.findIndex((t) => t.key === tab);
    if (index < TABS.length - 1) setTab(TABS[index + 1].key);
  };



  // ---------- Render ----------

  if (!canManage) {
    return (
      <div className="p-6 max-w-3xl mx-auto">
        <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-4 py-3">
          Only Senior CSR and Admin can create or edit packages.
        </p>
      </div>
    );
  }

  if (loading) return <div className="p-6 text-sm text-ink-secondary">Loading package…</div>;



  return (
    <div className="max-w-4xl mx-auto px-4 pt-6">

      <Link to="/admin/packages" className="inline-flex items-center gap-1.5 text-sm text-ink-secondary hover:text-sky-primary mb-3">
        <ArrowLeft className="w-4 h-4" /> Back to packages
      </Link>



      <div className="flex flex-wrap items-start justify-between gap-3 mb-5">

        <div>
          <h1 className="text-2xl font-bold text-navy-main">{editingId ? 'Edit package' : 'New package'}</h1>
          <p className="text-sm text-ink-secondary">
            Fill in each tab, then press Save draft or Publish at the bottom. The buttons stay on screen.
          </p>
        </div>

        <button
          type="button"
          onClick={() => aiFileRef.current?.click()}
          disabled={extracting}
          className="flex items-center gap-1.5 text-xs font-semibold text-violet-600 border border-violet-200 bg-violet-50 hover:bg-violet-100 rounded-lg px-3 py-2 disabled:opacity-50"
        >
          <ImagePlus className="w-3.5 h-3.5" />
          {extracting ? 'Reading image…' : 'Fill from Image'}
        </button>

        <input ref={aiFileRef} type="file" accept="image/*" onChange={handleAiImage} className="hidden" />

      </div>

      {extractNote && (
        <p className="text-xs text-violet-600 bg-violet-50 border border-violet-200 rounded-lg px-3 py-2 mb-4">✨ {extractNote}</p>
      )}



      {/* Tabs */}
      <div className="flex gap-1 overflow-x-auto border-b border-cloud-200 mb-6">
        {TABS.map((t, i) => (
          <button
            key={t.key}
            type="button"
            aria-pressed={tab === t.key} onClick={() => setTab(t.key)}
            className={`whitespace-nowrap px-4 py-3 text-sm font-semibold border-b-2 -mb-px transition-colors ${
              tab === t.key
                ? 'border-sky-primary text-sky-primary'
                : 'border-transparent text-ink-secondary hover:text-ink-primary'
            }`}
          >
            <span className="text-xs text-ink-muted mr-1.5">{i + 1}</span>
            {t.label}
          </button>
        ))}
      </div>



      {/* Panels */}
      <div className="bg-white border border-cloud-200 rounded-2xl p-6 mb-6 space-y-5">

        {tab === 'basics' && (
          <>
            <Field htmlFor="title" label="Package name" required>
              <input id="title" name="title" value={form.title} onChange={handleChange} placeholder="e.g. 5D4N Boracay Island Escape" className={inputClass} />
            </Field>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field htmlFor="destination" label="Destination" required>
                <input id="destination" name="destination" value={form.destination} onChange={handleChange} placeholder="e.g. Boracay" className={inputClass} />
              </Field>

              <Field htmlFor="category" label="Category" required>
                <select
                  id="category" name="category"
                  value={form.category}
                  onChange={(e) => {
                    handleChange(e);

                    // Ang "international" na category ay palaging labas ng bansa
                    if (e.target.value === 'international') {
                      setForm((prev) => ({ ...prev, travel_scope: 'international' }));
                    }
                  }}
                  className={`${inputClass} capitalize`}
                >
                  {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </Field>
            </div>

            {/* Saan pupunta ang trip? Ito ang nagpapasya kung passport o government ID ang hihingin sa customer.
                Puwedeng "labas ng bansa" kahit ang category ay cruise o educational. */}
            <Field htmlFor="travel_scope" label="Trip location (decides the ID we ask from travelers)" required>
              <select id="travel_scope" name="travel_scope" value={form.travel_scope} onChange={handleChange} className={inputClass}>
                <option value="local">Inside the Philippines (travelers show a valid government ID)</option>
                <option value="international">Outside the Philippines (travelers show a passport)</option>
              </select>
            </Field>

            {/* CHANGED: optional package type. If it is left as None, the package stays a normal package. */}
            <Field htmlFor="package_type" label="Package type" hint="Optional. Leave it as None for a normal package. Customers can filter packages by this type.">
              <select id="package_type" name="package_type" value={form.package_type} onChange={handleChange} className={inputClass}>
                {PACKAGE_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
              </select>
            </Field>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field htmlFor="price_per_pax" label="Price per person (₱)" required hint="The main price of the package. Each departure date can have its own price in the Dates tab.">
                <input id="price_per_pax" name="price_per_pax" type="number" min="0" step="0.01" value={form.price_per_pax} onChange={handleChange} className={inputClass} />
              </Field>

              <Field htmlFor="duration_days" label="Duration (days)" required>
                <input id="duration_days" name="duration_days" type="number" min="1" value={form.duration_days} onChange={handleChange} className={inputClass} />
              </Field>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field htmlFor="best_travel_months" label="Best travel months">
                <input id="best_travel_months" name="best_travel_months" value={form.best_travel_months} onChange={handleChange} placeholder="e.g. December - February" className={inputClass} />
              </Field>

              <Field htmlFor="expires_at" label="Package expires on" hint="Optional. Customers no longer see it after this date.">
                <input id="expires_at" name="expires_at" type="date" value={form.expires_at} onChange={handleChange} className={inputClass} />
              </Field>
            </div>
          </>
        )}



        {tab === 'story' && (
          <>
            <Field htmlFor="description" label="Description">
              <div className="flex justify-end mb-1">
                <button
                  type="button"
                  onClick={handleAiPolish}
                  disabled={aiPolishing}
                  className="flex items-center gap-1 text-xs font-semibold text-violet-600 hover:text-violet-700 disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {aiPolishing ? 'Polishing…' : 'AI Polish'}
                </button>
              </div>

              <textarea id="description" name="description" value={form.description} onChange={handleChange} rows={7} placeholder="A rough draft is fine. Use AI Polish to clean it up." className={inputClass} />
            </Field>

            <Field htmlFor="itinerary" label="Itinerary" hint="One line per day, for example: Day 1: Arrival and hotel check-in">
              <textarea id="itinerary" name="itinerary" value={form.itinerary} onChange={handleChange} rows={9} className={inputClass} />
            </Field>
          </>
        )}



        {tab === 'inclusions' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field htmlFor="inclusions" label="What's included" hint="One item per line">
              <textarea id="inclusions" name="inclusions" value={form.inclusions} onChange={handleChange} rows={10} className={inputClass} />
            </Field>

            <Field htmlFor="exclusions" label="What's not included" hint="One item per line">
              <textarea id="exclusions" name="exclusions" value={form.exclusions} onChange={handleChange} rows={10} className={inputClass} />
            </Field>
          </div>
        )}



        {tab === 'photos' && (
          <>
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-ink-secondary">The first photo is the cover shown on cards. JPG, PNG or WEBP, up to 5 MB each.</p>

              <Button variant="secondary" size="sm" loading={uploading} onClick={() => photoFileRef.current?.click()}>
                Add photos
              </Button>

              <input ref={photoFileRef} type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={handlePhotos} className="hidden" />
            </div>

            {images.length === 0 ? (
              <p className="text-sm text-ink-muted border-2 border-dashed border-cloud-200 rounded-xl py-10 text-center">No photos yet.</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {images.map((url, i) => (
                  <div key={url} className="relative rounded-xl overflow-hidden border border-cloud-200">
                    <img src={url} alt="" className="w-full aspect-[4/3] object-cover" />

                    {i === 0 && (
                      <span className="absolute top-2 left-2 bg-sky-primary text-white text-[11px] font-bold px-2 py-0.5 rounded">Cover</span>
                    )}

                    <div className="absolute bottom-2 right-2 flex gap-1">
                      {i !== 0 && (
                        <button type="button" onClick={() => makeCover(url)} className="bg-white/90 hover:bg-white text-xs font-semibold text-sky-primary px-2 py-1 rounded">
                          Make cover
                        </button>
                      )}

                      <button type="button" onClick={() => removeImage(url)} className="bg-white/90 hover:bg-white text-rose-600 p-1.5 rounded" title="Remove photo">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}



        {tab === 'dates' && (
          <>
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-ink-secondary">
                Add the dates customers can choose from. Each date has its own slots and its own price. A new date starts with the package price.
              </p>

              <Button variant="secondary" size="sm" onClick={addDeparture}>
                <Plus className="w-3.5 h-3.5" /> Add date
              </Button>
            </div>

            {departures.length === 0 ? (
              <p className="text-sm text-ink-muted border-2 border-dashed border-cloud-200 rounded-xl py-8 text-center">
                No departure dates yet. Without dates, customers type their own travel date.
              </p>
            ) : (
              <div className="space-y-2">
                {departures.map((d, i) => (
                  <div key={d.id || d.tempId} className="grid grid-cols-2 sm:grid-cols-[1fr_1fr_1fr_auto_auto] gap-3 items-end">

                    <Field label={i === 0 ? 'Departure date' : ''}>
                      <input aria-label={`Departure date ${i + 1}`} type="date" value={d.departure_date} onChange={(e) => updateDeparture(i, { departure_date: e.target.value })} className={inputClass} />
                    </Field>

                    <Field label={i === 0 ? 'Total slots' : ''}>
                      <input aria-label={`Total slots ${i + 1}`} type="number" min="0" value={d.total_slots} onChange={(e) => updateDeparture(i, { total_slots: e.target.value })} className={inputClass} />
                    </Field>

                    {/* CHANGED: the price of this date */}
                    <Field label={i === 0 ? 'Price per person (₱)' : ''}>
                      <input
                        aria-label={`Price per person for departure ${i + 1}`}
                        type="number"
                        min="0"
                        step="0.01"
                        value={d.price_per_pax}
                        onChange={(e) => updateDeparture(i, { price_per_pax: e.target.value })}
                        className={inputClass}
                      />
                    </Field>

                    <div className="hidden sm:block text-xs text-ink-muted pb-3">
                      {d.existing ? `${d.slots_remaining} left` : 'New'}
                    </div>

                    <button type="button" onClick={() => removeDeparture(i)} className="p-2.5 text-rose-600 hover:bg-rose-50 rounded-lg" title="Remove date">
                      <Trash2 className="w-4 h-4" />
                    </button>

                  </div>
                ))}
              </div>
            )}

            <div className="pt-4 border-t border-cloud-200">
              <p className="text-xs font-semibold text-ink-secondary mb-2">Package-level slots (used only when there are no dates)</p>

              <div className="grid grid-cols-2 gap-4">
                <Field htmlFor="total_slots" label="Total slots">
                  <input id="total_slots" name="total_slots" type="number" min="0" value={form.total_slots} onChange={handleChange} className={inputClass} />
                </Field>

                <Field htmlFor="slots_remaining" label="Slots remaining">
                  <input id="slots_remaining" name="slots_remaining" type="number" min="0" value={form.slots_remaining} onChange={handleChange} className={inputClass} />
                </Field>
              </div>
            </div>
          </>
        )}



        {tab === 'review' && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
              {[
                ['Name', form.title],
                ['Destination', form.destination],
                ['Category', form.category],
                ['Trip location', form.travel_scope === 'international' ? 'Outside the Philippines (passport)' : 'Inside the Philippines (government ID)'],
                ['Package type', (PACKAGE_TYPES.find((t) => t.key === form.package_type) || PACKAGE_TYPES[0]).label],
                ['Price per person', form.price_per_pax !== '' ? `₱${Number(form.price_per_pax).toLocaleString()}` : ''],
                ['Duration', form.duration_days ? `${form.duration_days} days` : ''],
                ['Best months', form.best_travel_months],
                ['Expires on', form.expires_at],
                ['Itinerary days', toLines(form.itinerary).length || ''],
                ['Inclusions', toLines(form.inclusions).length || ''],
                ['Photos', images.length || ''],
                ['Departure dates', departures.length || ''],
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4 border-b border-cloud-200 pb-2">
                  <span className="text-ink-muted">{label}</span>
                  <span className={`text-right capitalize ${value === '' ? 'text-amber-600' : 'text-ink-primary font-semibold'}`}>
                    {value === '' ? 'Not set' : value}
                  </span>
                </div>
              ))}
            </div>

            {editingId && currentStatus === 'published' && (
              <label className="flex items-center gap-2 text-sm text-ink-secondary">
                <input type="checkbox" name="is_active" checked={form.is_active} onChange={handleChange} />
                Active (visible to customers)
              </label>
            )}

            <p className="text-xs text-ink-muted">
              Save draft keeps this hidden from customers. Publish makes it visible.
            </p>
          </>
        )}

      </div>



      {/* Sticky action bar: always visible, so nobody scrolls to find Save */}
      <div className="package-form-actions sticky bottom-0 -mx-4 px-4 py-3 bg-white/95 backdrop-blur border-t border-cloud-200 flex flex-wrap items-center justify-between gap-3 z-20">

        <div className="min-w-0 flex-1">
          {error ? (
            <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">{error}</p>
          ) : (
            <p className="text-xs text-ink-muted">
              {uploading ? 'Uploading photos…' : `Step ${TABS.findIndex((t) => t.key === tab) + 1} of ${TABS.length}`}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Button variant="neutral" onClick={() => navigate('/admin/packages')}>Cancel</Button>

          {tab !== 'review' && (
            <Button variant="secondary" onClick={goNext}>Next</Button>
          )}

          <Button variant="secondary" loading={saving} disabled={uploading} onClick={() => save('draft')}>
            <Check className="w-4 h-4" /> Save draft
          </Button>

          <Button loading={saving} disabled={uploading} onClick={() => save('published')}>Publish</Button>
        </div>

      </div>

    </div>
  );
}
