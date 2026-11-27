// =====================================================================
// pages/admin/ManageStaffPage.jsx   (Route: /admin/staff, ADMIN LANG)
// UC-1.3 Manage CSR Account at UC-1.4 Manage Admin Account.
//
// Ano ang magagawa dito ng Admin:
//  - Gumawa ng bagong CSR o Admin account
//      (ang SERVER ang gumagawa ng temporary password; ipapakita ISANG BESES)
//  - Palitan ang role (CSR <-> Admin)
//  - I-deactivate / i-activate ang account
//  - Mag-reset ng password (bagong temporary password)
//
// Hindi ka makakagalaw sa sarili mong account dito, at laging may
// natitirang kahit isang active Admin (binabantayan ito ng server).
// =====================================================================

import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../services/apiClient';
import Button from '../../components/common/Button';



// Dalawang role lang ang pwedeng gawin dito (ayon sa diagram)
const STAFF_ROLE_OPTIONS = [
  { value: 'csr', label: 'CSR' },
  { value: 'admin', label: 'Admin' },
];

const EMPTY_FORM = { full_name: '', email: '', contact_number: '', role: 'csr' };



// Pangalan ng role na maayos tingnan
function roleLabel(role) {
  if (role === 'admin') return 'Admin';
  if (role === 'csr') return 'CSR';
  return role;
}



// Petsa na madaling basahin
function formatDate(value) {
  if (!value) return '-';
  return new Date(value).toLocaleDateString();
}



export default function ManageStaffPage() {
  const { user } = useAuth();

  // ---- Listahan ----
  const [staffList, setStaffList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [notice, setNotice] = useState('');

  // ---- Form ng bagong staff ----
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // ---- Kumpirmasyon (deactivate / activate / reset) ----
  // Hugis: { staff, action }  action = 'deactivate' | 'activate' | 'reset'
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [confirmError, setConfirmError] = useState('');
  const [working, setWorking] = useState(false);

  // ---- Temporary password na ipapakita ISANG BESES ----
  // Hugis: { name, password, reason }
  const [tempInfo, setTempInfo] = useState(null);
  const [copied, setCopied] = useState(false);

  // id ng row na nagpapalit ng role ngayon
  const [roleBusyId, setRoleBusyId] = useState('');



  // -------------------------------------------------------------------
  // Kunin ang listahan ng staff mula sa server
  // -------------------------------------------------------------------
  async function loadStaff() {
    setPageError('');

    try {
      const result = await apiRequest('/staff');
      setStaffList(result.staff || []);
    } catch (err) {
      setPageError(err.message || 'Could not load the staff list.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(function () {
    loadStaff();
  }, []);



  // -------------------------------------------------------------------
  // Form handlers
  // -------------------------------------------------------------------
  function handleFormChange(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  function openForm() {
    setForm(EMPTY_FORM);
    setFormError('');
    setShowForm(true);
  }

  function closeForm() {
    setShowForm(false);
    setFormError('');
  }



  // Gumawa ng bagong staff
  async function handleCreate(e) {
    e.preventDefault();
    setFormError('');
    setNotice('');

    // Simpleng tseke bago ipadala (inuulit din ng server ang tseke)
    if (form.full_name.trim() === '') {
      setFormError('Full name is required.');
      return;
    }

    if (form.email.trim() === '') {
      setFormError('Email is required.');
      return;
    }

    setSaving(true);

    try {
      // Hindi tayo nagpapadala ng password; ang server ang gagawa
      const payload = {
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        role: form.role,
      };

      if (form.contact_number.trim() !== '') {
        payload.contact_number = form.contact_number.trim();
      }

      const result = await apiRequest('/staff', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      setShowForm(false);
      setCopied(false);
      setTempInfo({
        name: form.full_name.trim(),
        password: result.temporary_password || '',
        reason: 'created',
      });

      loadStaff();
    } catch (err) {
      setFormError(err.message || 'Could not create the account.');
    } finally {
      setSaving(false);
    }
  }



  // -------------------------------------------------------------------
  // Palitan ang role (dropdown sa row)
  // -------------------------------------------------------------------
  async function handleRoleChange(staff, newRole) {
    if (newRole === staff.role) return;

    setNotice('');
    setPageError('');
    setRoleBusyId(staff.id);

    try {
      await apiRequest('/staff/' + staff.id + '/role', {
        method: 'PATCH',
        body: JSON.stringify({ role: newRole }),
      });

      setNotice(staff.full_name + ' is now ' + roleLabel(newRole) + '.');
    } catch (err) {
      setPageError(err.message || 'Could not change the role.');
    } finally {
      setRoleBusyId('');
      // I-reload para laging tugma sa database ang nakikita
      loadStaff();
    }
  }



  // -------------------------------------------------------------------
  // Kumpirmasyon ng deactivate / activate / reset
  // -------------------------------------------------------------------
  function askConfirm(staff, action) {
    setNotice('');
    setConfirmError('');
    setConfirmTarget({ staff: staff, action: action });
  }

  function cancelConfirm() {
    setConfirmTarget(null);
    setConfirmError('');
  }

  async function runConfirmed() {
    if (!confirmTarget) return;

    const staff = confirmTarget.staff;
    const action = confirmTarget.action;

    setWorking(true);
    setConfirmError('');

    try {
      if (action === 'deactivate' || action === 'activate') {
        await apiRequest('/staff/' + staff.id + '/active', {
          method: 'PATCH',
          body: JSON.stringify({ is_active: action === 'activate' }),
        });

        setNotice(staff.full_name + (action === 'activate' ? ' was activated.' : ' was deactivated.'));
      }

      if (action === 'reset') {
        const result = await apiRequest('/staff/' + staff.id + '/reset-password', {
          method: 'POST',
        });

        setCopied(false);
        setTempInfo({
          name: staff.full_name,
          password: result.temporary_password || '',
          reason: 'reset',
        });
      }

      setConfirmTarget(null);
      loadStaff();
    } catch (err) {
      // Halimbawa: "There must always be at least one active admin"
      setConfirmError(err.message || 'Something went wrong.');
    } finally {
      setWorking(false);
    }
  }



  // -------------------------------------------------------------------
  // Copy ng temporary password
  // -------------------------------------------------------------------
  async function copyPassword() {
    if (!tempInfo) return;

    try {
      await navigator.clipboard.writeText(tempInfo.password);
      setCopied(true);
    } catch (err) {
      // Kung hindi pinayagan ng browser, mano-mano na lang ang pag-copy
      setCopied(false);
    }
  }

  function closeTempInfo() {
    // Binubura natin sa memory ang password pagkasara
    setTempInfo(null);
    setCopied(false);
  }



  // Text sa kumpirmasyon
  function confirmText() {
    if (!confirmTarget) return { title: '', body: '', button: '', danger: false };

    const name = confirmTarget.staff.full_name;

    if (confirmTarget.action === 'deactivate') {
      return {
        title: 'Deactivate account?',
        body: name + ' will no longer be able to log in. You can activate the account again later.',
        button: 'Deactivate',
        danger: true,
      };
    }

    if (confirmTarget.action === 'activate') {
      return {
        title: 'Activate account?',
        body: name + ' will be able to log in again.',
        button: 'Activate',
        danger: false,
      };
    }

    return {
      title: 'Reset password?',
      body: 'A new temporary password will be created for ' + name + '. The old password will stop working, and they must set a new one at next login.',
      button: 'Reset password',
      danger: true,
    };
  }

  const confirmInfo = confirmText();



  return (
    <div className="p-6 space-y-6">

      {/* ---------- Header ---------- */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-navy-main">Manage Staff</h1>
          <p className="text-sm text-ink-secondary mt-1">
            Create and manage CSR and Admin accounts. New staff must change their temporary password at first login.
          </p>
        </div>

        <Button onClick={openForm}>+ Create Staff Account</Button>
      </div>



      {/* ---------- Mensahe ---------- */}
      {notice && (
        <p className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2">
          {notice}
        </p>
      )}

      {pageError && (
        <p className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-4 py-2">
          {pageError}
        </p>
      )}



      {/* ---------- Table ---------- */}
      <div className="bg-white rounded-xl shadow-sm border border-cloud-200 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-cloud-100 text-left text-ink-secondary">
            <tr>
              <th className="px-4 py-3 font-semibold">Name</th>
              <th className="px-4 py-3 font-semibold">Contact</th>
              <th className="px-4 py-3 font-semibold">Role</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 font-semibold">Created</th>
              <th className="px-4 py-3 font-semibold text-right">Actions</th>
            </tr>
          </thead>

          <tbody>
            {loading && (
              <tr>
                <td colSpan="6" className="px-4 py-6 text-center text-ink-muted">Loading…</td>
              </tr>
            )}

            {!loading && staffList.length === 0 && (
              <tr>
                <td colSpan="6" className="px-4 py-6 text-center text-ink-muted">
                  No staff accounts yet. Click "Create Staff Account".
                </td>
              </tr>
            )}

            {staffList.map(function (staff) {
              const isMe = user && staff.id === user.id;

              return (
                <tr key={staff.id} className="border-t border-cloud-200">

                  <td className="px-4 py-3">
                    <span className="font-medium text-ink-primary">{staff.full_name}</span>
                    {isMe && (
                      <span className="ml-2 text-xs bg-cloud-100 text-ink-secondary rounded-full px-2 py-0.5">You</span>
                    )}
                  </td>

                  <td className="px-4 py-3 text-ink-secondary">{staff.contact_number || '-'}</td>

                  <td className="px-4 py-3">
                    <select
                      value={staff.role}
                      disabled={isMe || roleBusyId === staff.id}
                      onChange={function (e) { handleRoleChange(staff, e.target.value); }}
                      className="border border-cloud-200 rounded-lg px-2 py-1 text-sm bg-white disabled:opacity-60"
                    >
                      {STAFF_ROLE_OPTIONS.map(function (opt) {
                        return <option key={opt.value} value={opt.value}>{opt.label}</option>;
                      })}
                    </select>
                  </td>

                  <td className="px-4 py-3">
                    {staff.is_active ? (
                      <span className="text-xs font-semibold bg-emerald-100 text-emerald-700 rounded-full px-2.5 py-1">Active</span>
                    ) : (
                      <span className="text-xs font-semibold bg-rose-100 text-rose-700 rounded-full px-2.5 py-1">Deactivated</span>
                    )}

                    {staff.must_change_password && (
                      <span className="ml-2 text-xs font-semibold bg-amber-100 text-amber-700 rounded-full px-2.5 py-1">
                        Must change password
                      </span>
                    )}
                  </td>

                  <td className="px-4 py-3 text-ink-secondary">{formatDate(staff.created_at)}</td>

                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">

                      <Button
                        size="sm" variant="neutral" disabled={isMe}
                        onClick={function () { askConfirm(staff, 'reset'); }}
                      >
                        Reset password
                      </Button>

                      {staff.is_active ? (
                        <Button
                          size="sm" variant="dangerOutline" disabled={isMe}
                          onClick={function () { askConfirm(staff, 'deactivate'); }}
                        >
                          Deactivate
                        </Button>
                      ) : (
                        <Button
                          size="sm" variant="secondary" disabled={isMe}
                          onClick={function () { askConfirm(staff, 'activate'); }}
                        >
                          Activate
                        </Button>
                      )}

                    </div>
                  </td>

                </tr>
              );
            })}
          </tbody>
        </table>
      </div>



      {/* ---------- Modal: Gumawa ng staff ---------- */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
          <form onSubmit={handleCreate} className="bg-white rounded-xl shadow-xl w-full max-w-md p-6 space-y-4">

            <h2 className="text-lg font-bold text-navy-main">Create Staff Account</h2>

            <div>
              <label className="block text-sm font-medium text-ink-secondary mb-1">Full name</label>
              <input
                name="full_name" value={form.full_name} onChange={handleFormChange} required
                className="w-full border border-cloud-200 rounded-lg px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-ink-secondary mb-1">Email</label>
              <input
                type="email" name="email" value={form.email} onChange={handleFormChange} required
                className="w-full border border-cloud-200 rounded-lg px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-ink-secondary mb-1">Contact number (optional)</label>
              <input
                name="contact_number" value={form.contact_number} onChange={handleFormChange}
                className="w-full border border-cloud-200 rounded-lg px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-ink-secondary mb-1">Role</label>
              <select
                name="role" value={form.role} onChange={handleFormChange}
                className="w-full border border-cloud-200 rounded-lg px-3 py-2 text-sm bg-white"
              >
                {STAFF_ROLE_OPTIONS.map(function (opt) {
                  return <option key={opt.value} value={opt.value}>{opt.label}</option>;
                })}
              </select>
            </div>

            <p className="text-xs text-ink-muted">
              A temporary password will be created for you to give to the staff member. They must change it at first login.
            </p>

            {formError && (
              <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">{formError}</p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="neutral" onClick={closeForm}>Cancel</Button>
              <Button type="submit" loading={saving}>Create Account</Button>
            </div>

          </form>
        </div>
      )}



      {/* ---------- Modal: Kumpirmasyon ---------- */}
      {confirmTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-sm p-6 space-y-4">

            <h2 className="text-lg font-bold text-navy-main">{confirmInfo.title}</h2>
            <p className="text-sm text-ink-secondary">{confirmInfo.body}</p>

            {confirmError && (
              <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">{confirmError}</p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="neutral" onClick={cancelConfirm}>Cancel</Button>
              <Button
                variant={confirmInfo.danger ? 'danger' : 'primary'}
                loading={working}
                onClick={runConfirmed}
              >
                {confirmInfo.button}
              </Button>
            </div>

          </div>
        </div>
      )}



      {/* ---------- Modal: Temporary password (isang beses lang) ---------- */}
      {tempInfo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6 space-y-4">

            <h2 className="text-lg font-bold text-navy-main">
              {tempInfo.reason === 'created' ? 'Account created' : 'Password reset'}
            </h2>

            <p className="text-sm text-ink-secondary">
              Temporary password for <span className="font-semibold">{tempInfo.name}</span>:
            </p>

            <div className="flex items-center gap-2">
              <code className="flex-1 bg-cloud-100 rounded-lg px-3 py-2 text-base font-mono tracking-wide select-all break-all">
                {tempInfo.password}
              </code>
              <Button size="sm" variant="secondary" onClick={copyPassword}>
                {copied ? 'Copied!' : 'Copy'}
              </Button>
            </div>

            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              This password is shown only once. It will not be shown again after you close this window.
              Give it to the staff member privately. They must change it at first login.
            </p>

            <div className="flex justify-end pt-2">
              <Button onClick={closeTempInfo}>Done</Button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
