import React, { useEffect, useRef, useState } from 'react';
import { supabase } from '../../services/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { Sparkles, ImagePlus } from 'lucide-react';


const CATEGORIES = ['domestic', 'international', 'cruise', 'educational'];

const EMPTY_FORM = {
  title: '', destination: '', category: 'domestic',
  price_per_pax: '', duration_days: '',
  description: '', best_travel_months: '', itinerary: '',
  total_slots: '', slots_remaining: '',
  inclusions: '', exclusions: '', is_active: true,
};

// 🆕 NEW — max upload size for the "Fill from Image" feature, enforced
// client-side before we ever read/send the file. Keeps the base64 payload
// (which runs ~33% bigger than the raw file) comfortably under the bumped
// 10mb express.json() limit in index.js.
const MAX_IMAGE_MB = 8;


// 🆕 NEW — both /api/v1/ai/polish routes now require a logged-in staff
// session (see index.js: verifyJwt + requireRole middleware). This grabs
// the current session's access token from Supabase and formats it the way
// the backend's verifyJwt expects: "Authorization: Bearer <token>". Without
// this, every request to AI Polish or Fill from Image gets rejected with
// "Unauthorized: Missing or invalid token format" before it ever reaches Gemini.
async function getAuthHeaders() {
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;

  if (!token) {
    throw new Error('You must be logged in as staff to use this feature.');
  }

  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export default function AdminPackagesPage() {
  const { profile } = useAuth();
  const canManage = ['senior_csr', 'admin'].includes(profile?.role);

  const [packages, setPackages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [aiPolishing, setAiPolishing] = useState(false);

  // 🆕 NEW — state for the image-based auto-fill flow. Kept separate from
  // aiPolishing since the two buttons can't run at the same time but are
  // otherwise independent features (text rewrite vs. form auto-fill).
  const [imageExtracting, setImageExtracting] = useState(false);
  const [extractNote, setExtractNote] = useState('');
  const imageInputRef = useRef(null);

  const fetchPackages = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('packages')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) setError(error.message);
    else setPackages(data);
    setLoading(false);
  };

  useEffect(() => { fetchPackages(); }, []);

  const openCreateModal = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setExtractNote('');
    setShowModal(true);
  };

  const openEditModal = (pkg) => {
    setEditingId(pkg.id);
    setForm({
      title: pkg.title,
      destination: pkg.destination,
      category: pkg.category,
      price_per_pax: pkg.price_per_pax,
      duration_days: pkg.duration_days,
      description: pkg.description || '',
      best_travel_months: pkg.best_travel_months || '',
      itinerary: (pkg.itinerary || []).join('\n'),
      total_slots: pkg.total_slots ?? '',
      slots_remaining: pkg.slots_remaining ?? '',
      inclusions: (pkg.inclusions || []).join('\n'),
      exclusions: (pkg.exclusions || []).join('\n'),
      is_active: pkg.is_active,
    });
    setExtractNote('');
    setShowModal(true);
  };

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm({ ...form, [name]: type === 'checkbox' ? checked : value });
  };

  const handleAiPolish = async () => {
    if (!form.description.trim()) {
      setError('Type a rough description first, then click AI Polish.');
      return;
    }
    setError('');
    setAiPolishing(true);

    try {
      const headers = await getAuthHeaders();
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/ai/polish`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          title: form.title,
          destination: form.destination,
          category: form.category,
          duration_days: form.duration_days,
          description: form.description,
        }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Server error');

      // 🆕 NEW — was missing before. If Gemini returns 200 OK but
      // polished_description comes back empty (same "thinking ate the
      // output" issue fixed in geminiService.js), this used to silently
      // overwrite the admin's original draft text with an empty string —
      // deleting what they typed with no error shown at all. Now it
      // leaves the existing description untouched and shows an error instead.
      if (!data.polished_description || !data.polished_description.trim()) {
        throw new Error('AI returned an empty description');
      }

      setForm((prev) => ({
        ...prev,
        description: data.polished_description,
        itinerary: data.suggested_itinerary?.length ? data.suggested_itinerary.join('\n') : prev.itinerary,
      }));

    } catch (err) {
      console.error('AI Polish error:', err);
      setError('AI Polish failed — try again in a bit.');
    } finally {
      setAiPolishing(false);
    }
  };

  // 🆕 NEW — image-based auto-fill. Reads the picked file as base64,
  // sends it to the new /ai/polish/extract-from-image endpoint, then
  // merges back only the fields Gemini was actually confident about.
  // Manual typing and AI Polish (text) are both untouched by this —
  // this is a third, optional way to start filling the form, not a
  // replacement. Works for a flyer with real printed details, a plain
  // scenic photo, or a mix of both; the "notes" field tells the admin
  // which case they're in.
  const handleImagePick = () => {
    imageInputRef.current?.click();
  };

  const handleImageChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // allow picking the same file again later
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('That file isn\'t an image — pick a photo or screenshot instead.');
      return;
    }
    if (file.size > MAX_IMAGE_MB * 1024 * 1024) {
      setError(`Image is too large — please use something under ${MAX_IMAGE_MB}MB.`);
      return;
    }

    setError('');
    setExtractNote('');
    setImageExtracting(true);

    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error('Could not read that file.'));
        reader.readAsDataURL(file);
      });
      const imageBase64 = dataUrl.split(',')[1];

      const headers = await getAuthHeaders();
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/ai/polish/extract-from-image`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ imageBase64, mimeType: file.type }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Server error');

      // Only overwrite a field if the AI actually returned something for
      // it — never blank out something the admin already typed just
      // because this particular image didn't show that detail.
      setForm((prev) => ({
        ...prev,
        title: data.title || prev.title,
        destination: data.destination || prev.destination,
        category: data.category || prev.category,
        price_per_pax: data.price_per_pax != null ? String(data.price_per_pax) : prev.price_per_pax,
        duration_days: data.duration_days != null ? String(data.duration_days) : prev.duration_days,
        description: data.description || prev.description,
        best_travel_months: data.best_travel_months || prev.best_travel_months,
        itinerary: data.itinerary?.length ? data.itinerary.join('\n') : prev.itinerary,
      }));

      if (data.notes) setExtractNote(data.notes);

    } catch (err) {
      console.error('Image extract error:', err);
      // TEMPORARY — showing the real error message on screen so we can
      // actually see what's failing, instead of the generic fallback.
      // Revert this to the generic message once the real issue is found.
      setError(`Could not read that image: ${err.message}`);
    } finally {
      setImageExtracting(false);
    }
  };

  const buildPayload = (status) => ({
    title: form.title,
    destination: form.destination,
    category: form.category,
    price_per_pax: Number(form.price_per_pax),
    duration_days: Number(form.duration_days),
    description: form.description,
    best_travel_months: form.best_travel_months,
    itinerary: form.itinerary.split('\n').map((s) => s.trim()).filter(Boolean),
    total_slots: form.total_slots === '' ? null : Number(form.total_slots),
    slots_remaining: form.slots_remaining === '' ? (form.total_slots === '' ? null : Number(form.total_slots)) : Number(form.slots_remaining),
    inclusions: form.inclusions.split('\n').map((s) => s.trim()).filter(Boolean),
    exclusions: form.exclusions.split('\n').map((s) => s.trim()).filter(Boolean),
    is_active: status === 'published' ? true : form.is_active,
    status,
  });

  const submitWithStatus = async (status) => {
    setSaving(true);
    setError('');

    const payload = buildPayload(status);
    const { error } = editingId
      ? await supabase.from('packages').update(payload).eq('id', editingId)
      : await supabase.from('packages').insert(payload);

    setSaving(false);
    if (error) { setError(error.message); return; }

    setShowModal(false);
    fetchPackages();
  };

  const handleDelete = async (pkg) => {
    if (!window.confirm(`Delete "${pkg.title}"? This can't be undone.`)) return;
    const { error } = await supabase.from('packages').delete().eq('id', pkg.id);
    if (error) setError(error.message);
    else fetchPackages();
  };

  const toggleActive = async (pkg) => {
    const { error } = await supabase.from('packages').update({ is_active: !pkg.is_active }).eq('id', pkg.id);
    if (error) setError(error.message);
    else fetchPackages();
  };

  return (
    <div className="p-6 space-y-6">

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-navy-main">Manage Packages</h1>
          <p className="text-ink-secondary text-sm">Create and update the travel packages customers can browse and book.</p>
        </div>
        {canManage && (
          <button onClick={openCreateModal} className="bg-brand-red hover:bg-brand-redDeep text-white text-sm font-semibold px-4 py-2 rounded-lg shadow-soft">
            + New Package
          </button>
        )}
      </div>

      {!canManage && (
        <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          Your role has view-only access to packages. Only Senior CSR and Admin can create, edit, or delete.
        </p>
      )}
      {error && <p className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">{error}</p>}

      <div className="bg-white rounded-xl border border-cyan-pale shadow-soft overflow-hidden">
        {loading ? (
          <p className="p-6 text-sm text-ink-secondary">Loading packages…</p>
        ) : packages.length === 0 ? (
          <p className="p-6 text-sm text-ink-secondary">No packages yet. {canManage ? 'Click "New Package" to add the first one.' : ''}</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-cloud-100 text-ink-secondary text-left">
              <tr>
                <th className="px-4 py-3 font-medium">Title</th>
                <th className="px-4 py-3 font-medium">Destination</th>
                <th className="px-4 py-3 font-medium">Category</th>
                <th className="px-4 py-3 font-medium">Price / pax</th>
                <th className="px-4 py-3 font-medium">Slots</th>
                <th className="px-4 py-3 font-medium">Status</th>
                {canManage && <th className="px-4 py-3 font-medium text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-cyan-pale">
              {packages.map((pkg) => (
                <tr key={pkg.id}>
                  <td className="px-4 py-3 font-medium text-navy-main">{pkg.title}</td>
                  <td className="px-4 py-3 text-ink-secondary">{pkg.destination}</td>
                  <td className="px-4 py-3 text-ink-secondary capitalize">{pkg.category}</td>
                  <td className="px-4 py-3 text-ink-secondary">₱{Number(pkg.price_per_pax).toLocaleString()}</td>
                  <td className="px-4 py-3 text-ink-secondary">
                    {pkg.slots_remaining ?? '—'}{pkg.total_slots ? ` / ${pkg.total_slots}` : ''}
                  </td>
                  <td className="px-4 py-3">
                    {pkg.status === 'draft' ? (
                      <span className="text-xs font-semibold px-2 py-1 rounded-full bg-cloud-200 text-ink-secondary">Draft</span>
                    ) : (
                      <button
                        disabled={!canManage}
                        onClick={() => toggleActive(pkg)}
                        className={`text-xs font-semibold px-2 py-1 rounded-full ${
                          pkg.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-cloud-200 text-ink-secondary'
                        } ${canManage ? 'cursor-pointer' : 'cursor-default'}`}
                      >
                        {pkg.is_active ? 'Active' : 'Paused'}
                      </button>
                    )}
                  </td>
                  {canManage && (
                    <td className="px-4 py-3 text-right space-x-3">
                      <button onClick={() => openEditModal(pkg)} className="text-sky-primary font-medium hover:underline">Edit</button>
                      <button onClick={() => handleDelete(pkg)} className="text-rose-600 font-medium hover:underline">Delete</button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-navy-main/40 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl w-full max-w-lg p-6 space-y-4 max-h-[90vh] overflow-y-auto shadow-softLg">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-navy-main">{editingId ? 'Edit Package' : 'New Package'}</h2>

              {/* 🆕 NEW — "Fill from Image" is fully optional. Admin can
                  ignore it and just type into the fields below as always,
                  or use AI Polish for the description only, or use this to
                  try auto-filling the whole form from a photo/flyer. */}
              {!editingId && (
                <div className="flex flex-col items-end gap-1">
                  <button
                    type="button"
                    onClick={handleImagePick}
                    disabled={imageExtracting}
                    className="flex items-center gap-1 text-xs font-semibold text-sky-primary hover:text-sky-primary/80 disabled:opacity-50"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    {imageExtracting ? 'Reading image…' : 'Fill from Image'}
                  </button>
                  <input
                    ref={imageInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleImageChange}
                    className="hidden"
                  />
                </div>
              )}
            </div>

            {/* 🆕 NEW — shows what the AI actually read vs. guessed, so the
                admin doesn't blindly trust a price/duration it may not have
                been confident about. Always double-check before publishing. */}
            {extractNote && (
              <p className="text-xs text-violet-700 bg-violet-50 border border-violet-200 rounded-lg px-3 py-2">
                {extractNote} — double-check the filled fields before saving.
              </p>
            )}

            <div className="space-y-3">
              <input name="title" required placeholder="Package Name" value={form.title} onChange={handleChange}
                className="w-full px-3 py-2 rounded-lg border border-cyan-pale text-sm focus:outline-none focus:ring-2 focus:ring-sky-primary" />
              <input name="destination" required placeholder="Destination" value={form.destination} onChange={handleChange}
                className="w-full px-3 py-2 rounded-lg border border-cyan-pale text-sm focus:outline-none focus:ring-2 focus:ring-sky-primary" />

              <select name="category" value={form.category} onChange={handleChange}
                className="w-full px-3 py-2 rounded-lg border border-cyan-pale text-sm capitalize focus:outline-none focus:ring-2 focus:ring-sky-primary">
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>

              <div className="grid grid-cols-2 gap-3">
                <input name="price_per_pax" type="number" min="0" step="0.01" required placeholder="Price per pax"
                  value={form.price_per_pax} onChange={handleChange} className="px-3 py-2 rounded-lg border border-cyan-pale text-sm focus:outline-none focus:ring-2 focus:ring-sky-primary" />
                <input name="duration_days" type="number" min="1" required placeholder="Duration (days)"
                  value={form.duration_days} onChange={handleChange} className="px-3 py-2 rounded-lg border border-cyan-pale text-sm focus:outline-none focus:ring-2 focus:ring-sky-primary" />
              </div>

              <input name="best_travel_months" placeholder="Best Travel Months (e.g. December - February)"
                value={form.best_travel_months} onChange={handleChange} className="w-full px-3 py-2 rounded-lg border border-cyan-pale text-sm focus:outline-none focus:ring-2 focus:ring-sky-primary" />

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-ink-secondary">Description (rough draft is fine)</label>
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
                <textarea name="description" placeholder="Description" value={form.description} onChange={handleChange}
                  rows={3} className="w-full px-3 py-2 rounded-lg border border-cyan-pale text-sm focus:outline-none focus:ring-2 focus:ring-sky-primary" />
              </div>

              <textarea name="itinerary" placeholder="Basic Itinerary (one line per day, e.g. 'Day 1: Arrival & hotel check-in')"
                value={form.itinerary} onChange={handleChange} rows={3} className="w-full px-3 py-2 rounded-lg border border-cyan-pale text-sm focus:outline-none focus:ring-2 focus:ring-sky-primary" />

              <div className="grid grid-cols-2 gap-3">
                <input name="total_slots" type="number" min="0" placeholder="Total Slots"
                  value={form.total_slots} onChange={handleChange} className="px-3 py-2 rounded-lg border border-cyan-pale text-sm focus:outline-none focus:ring-2 focus:ring-sky-primary" />
                <input name="slots_remaining" type="number" min="0" placeholder="Slots Remaining"
                  value={form.slots_remaining} onChange={handleChange} className="px-3 py-2 rounded-lg border border-cyan-pale text-sm focus:outline-none focus:ring-2 focus:ring-sky-primary" />
              </div>

              <textarea name="inclusions" placeholder="Inclusions (one per line)" value={form.inclusions} onChange={handleChange}
                rows={3} className="w-full px-3 py-2 rounded-lg border border-cyan-pale text-sm focus:outline-none focus:ring-2 focus:ring-sky-primary" />
              <textarea name="exclusions" placeholder="Exclusions (one per line)" value={form.exclusions} onChange={handleChange}
                rows={3} className="w-full px-3 py-2 rounded-lg border border-cyan-pale text-sm focus:outline-none focus:ring-2 focus:ring-sky-primary" />

              {editingId && (
                <label className="flex items-center gap-2 text-sm text-ink-secondary">
                  <input type="checkbox" name="is_active" checked={form.is_active} onChange={handleChange} />
                  Active (visible to customers, only applies once published)
                </label>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-lg text-sm font-semibold border border-sky-primary text-sky-primary hover:bg-cloud-100">
                  Cancel
                </button>
                <button type="button" disabled={saving} onClick={() => submitWithStatus('draft')}
                  className="px-4 py-2 rounded-lg text-sm font-semibold border border-sky-primary text-sky-primary hover:bg-cloud-100 disabled:opacity-60">
                  Save Draft
                </button>
                <button type="button" disabled={saving} onClick={() => submitWithStatus('published')}
                  className="px-4 py-2 rounded-lg text-sm font-semibold bg-brand-red hover:bg-brand-redDeep text-white disabled:opacity-60">
                  {saving ? 'Saving…' : 'Publish'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}