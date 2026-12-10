import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../services/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import Button from '../../components/common/Button';



export default function AdminPackagesPage() {
  const { profile } = useAuth();
  const canManage = ['csr', 'admin'].includes(profile?.role);

  const [packages, setPackages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // CHANGED (UC-2.5): message shown after a package is deleted or unpublished ('' = none)
  const [notice, setNotice] = useState('');



  const fetchPackages = async () => {
    setLoading(true);

    const { data, error: loadError } = await supabase
      .from('packages')
      .select('*')
      .order('created_at', { ascending: false });

    if (loadError) setError(loadError.message);
    else setPackages(data);

    setLoading(false);
  };

  useEffect(() => { fetchPackages(); }, []);



  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');



  // Look first: a package that already has bookings must never be erased.
  const openDelete = async (pkg) => {
    setDeleteError('');
    setNotice('');

    const { count, error: countError } = await supabase
      .from('bookings')
      .select('id', { count: 'exact', head: true })
      .eq('package_id', pkg.id);

    if (countError) { setError(countError.message); return; }

    setDeleteTarget({ pkg, bookingCount: count || 0 });
  };



  const confirmDelete = async () => {
    setDeleting(true);
    setDeleteError('');

    const { data, error: delError } = await supabase
      .from('packages')
      .delete()
      .eq('id', deleteTarget.pkg.id)
      .select('id');

    setDeleting(false);

    // CHANGED (UC-2.5): short safe message instead of the raw database text
    if (delError) {
      setDeleteError('The package could not be deleted. Please try again.');
      return;
    }

    // With row-level security a blocked delete returns no error and no rows
    if (!data || data.length === 0) {
      setDeleteError('Nothing was deleted. Your role may not be allowed to delete, or other records still depend on this package.');
      return;
    }

    // CHANGED (UC-2.5): show a confirmation after the delete (step 2.2 of the use case)
    const deletedTitle = deleteTarget.pkg.title;
    setDeleteTarget(null);
    setNotice('Package deleted: ' + deletedTitle);
    fetchPackages();
  };



  const pauseInstead = async () => {
    setDeleting(true);
    const { error: pauseError } = await supabase.from('packages').update({ is_active: false }).eq('id', deleteTarget.pkg.id);
    setDeleting(false);

    if (pauseError) { setDeleteError('The package could not be unpublished. Please try again.'); return; }

    // CHANGED (UC-2.5): confirmation after unpublishing
    const pausedTitle = deleteTarget.pkg.title;
    setDeleteTarget(null);
    setNotice('Package unpublished: ' + pausedTitle + '. Customers no longer see it.');
    fetchPackages();
  };

  const toggleActive = async (pkg) => {
    const { error } = await supabase.from('packages').update({ is_active: !pkg.is_active }).eq('id', pkg.id);
    if (error) setError(error.message);
    else fetchPackages();
  };

  return (
    <div className="p-6 space-y-6">

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-main">Manage Packages</h1>
          <p className="text-ink-secondary text-sm">Create and update the travel packages customers can browse and book.</p>
        </div>
        {canManage && (
          <Link to="/admin/packages/new" className="inline-flex items-center min-h-11 bg-sky-primary hover:bg-sky-deep text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors">
            + New Package
          </Link>
        )}
      </div>

      {!canManage && (
        <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          Your role has view-only access to packages. Only CSR and Admin can create, edit, or delete.
        </p>
      )}
      {error && <p className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">{error}</p>}

      {/* CHANGED (UC-2.5): confirmation message */}
      {notice && (
        <p role="status" className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">{notice}</p>
      )}

      <div role="region" aria-label="Package list" tabIndex={0} className="staff-table bg-white rounded-xl border border-cloud-200 overflow-x-auto">
        {loading ? (
          <p className="p-6 text-sm text-ink-secondary">Loading packages…</p>
        ) : packages.length === 0 ? (
          <p className="p-6 text-sm text-ink-secondary">No packages yet. {canManage ? 'Click "New Package" to add the first one.' : ''}</p>
        ) : (
          <table className="w-full min-w-[740px] text-sm">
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
                  <td data-label="Title" className="px-4 py-3 font-medium text-navy-main">{pkg.title}</td>
                  <td data-label="Destination" className="px-4 py-3 text-ink-secondary">{pkg.destination}</td>
                  <td data-label="Category" className="px-4 py-3 text-ink-secondary capitalize">{pkg.category}</td>
                  <td data-label="Price / pax" className="px-4 py-3 text-ink-secondary">₱{Number(pkg.price_per_pax).toLocaleString()}</td>
                  <td data-label="Slots" className="px-4 py-3 text-ink-secondary">
                    {pkg.slots_remaining ?? '—'}{pkg.total_slots ? ` / ${pkg.total_slots}` : ''}
                  </td>
                  <td data-label="Status" className="px-4 py-3">
                    {pkg.status === 'draft' ? (
                      <span className="text-xs font-semibold px-2 py-1 rounded-full bg-cloud-200 text-ink-secondary">Unpublished (draft)</span>
                    ) : (
                      <button
                        disabled={!canManage}
                        onClick={() => toggleActive(pkg)}
                        title={pkg.is_active ? 'Click to unpublish' : 'Click to publish'}
                        className={`text-xs font-semibold px-2 py-1 rounded-full ${
                          pkg.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-cloud-200 text-ink-secondary'
                        } ${canManage ? 'cursor-pointer' : 'cursor-default'}`}
                      >
                        {pkg.is_active ? 'Published' : 'Unpublished'}
                      </button>
                    )}
                  </td>
                  {canManage && (
                    <td data-label="Actions" className="px-4 py-3 text-right space-x-3">
                      <Link to={`/admin/packages/${pkg.id}/edit`} className="text-sky-primary font-medium hover:underline">Edit</Link>
                      <button onClick={() => openDelete(pkg)} className="text-rose-600 font-medium hover:underline">Delete</button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>


      {deleteTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-navy-main/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-softLg">

            {deleteTarget.bookingCount > 0 ? (
              <>
                <h3 className="text-lg font-bold text-navy-main mb-2">This package can't be deleted</h3>
                <p className="text-sm text-ink-secondary mb-1">{deleteTarget.pkg.title}</p>
                <p className="text-xs text-ink-muted mb-4">
                  It has {deleteTarget.bookingCount} booking{deleteTarget.bookingCount === 1 ? '' : 's'}, and deleting it would erase
                  your customers' records. You can unpublish it instead, so customers no longer see it.
                </p>
              </>
            ) : (
              <>
                <h3 className="text-lg font-bold text-navy-main mb-2">Delete this package?</h3>
                <p className="text-sm text-ink-secondary mb-1">{deleteTarget.pkg.title}</p>
                <p className="text-xs text-ink-muted mb-4">It has no bookings. This cannot be undone.</p>
              </>
            )}

            {deleteError && (
              <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 mb-3">{deleteError}</p>
            )}

            <div className="flex gap-2">
              <Button variant="neutral" className="flex-1" onClick={() => setDeleteTarget(null)}>Back</Button>

              {deleteTarget.bookingCount > 0 ? (
                <Button className="flex-1" loading={deleting} onClick={pauseInstead}>Unpublish package</Button>
              ) : (
                <Button variant="danger" className="flex-1" loading={deleting} onClick={confirmDelete}>Delete</Button>
              )}
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
