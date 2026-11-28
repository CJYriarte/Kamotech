/*
  CustomerAccountsPage.jsx   (Route: /admin/customers, ADMIN ONLY)
  UC-1.2 Manage Customer Account: the Admin can deactivate a customer
  account, and activate it again.

  What this page does:
  - Shows the list of customers (name, contact, status, date created).
  - Lets the Admin search by name or contact number.
  - Deactivate: the customer can no longer log in. Nothing is deleted.
    The bookings of the customer stay as they are.
  - Activate: the customer can log in again.

  The real work is done by the server (Express), because blocking a login
  needs a secret key that must never be placed in the browser.
*/

import React, { useState, useEffect } from 'react';
import { apiRequest } from '../../services/apiClient';
import Button from '../../components/common/Button';



/* Make the date easy to read */
function formatDate(value) {
  if (!value) return '-';
  return new Date(value).toLocaleDateString();
}



export default function CustomerAccountsPage() {
  /* The list and the page state */
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');

  /*
    The confirm window.
    confirmTarget is { customer, wantActive } or null when closed.
  */
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [confirmError, setConfirmError] = useState('');
  const [working, setWorking] = useState(false);



  /* Get the list of customers from the server */
  async function loadCustomers() {
    setPageError('');

    try {
      const result = await apiRequest('/customers');
      setCustomers(result.customers || []);
    } catch (err) {
      setPageError(err.message || 'Could not load the customers.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(function () {
    loadCustomers();
  }, []);



  /* Open the confirm window */
  function askConfirm(customer, wantActive) {
    setNotice('');
    setConfirmError('');
    setConfirmTarget({ customer: customer, wantActive: wantActive });
  }

  function cancelConfirm() {
    setConfirmTarget(null);
    setConfirmError('');
  }



  /* The Admin pressed the confirm button: tell the server */
  async function runConfirmed() {
    if (!confirmTarget) return;

    const customer = confirmTarget.customer;
    const wantActive = confirmTarget.wantActive;

    setWorking(true);
    setConfirmError('');

    try {
      await apiRequest('/customers/' + customer.id + '/active', {
        method: 'PATCH',
        body: JSON.stringify({ is_active: wantActive }),
      });

      setNotice(customer.full_name + (wantActive ? ' was activated.' : ' was deactivated.'));
      setConfirmTarget(null);
      loadCustomers();
    } catch (err) {
      setConfirmError(err.message || 'Something went wrong.');
    } finally {
      setWorking(false);
    }
  }



  /* Search by name or contact number */
  const searchText = search.trim().toLowerCase();

  const visibleCustomers = customers.filter(function (customer) {
    if (searchText === '') return true;

    const name = String(customer.full_name || '').toLowerCase();
    const contact = String(customer.contact_number || '').toLowerCase();

    return name.includes(searchText) || contact.includes(searchText);
  });



  /* Words for the confirm window */
  let confirmTitle = '';
  let confirmBody = '';
  let confirmButton = '';

  if (confirmTarget) {
    if (confirmTarget.wantActive) {
      confirmTitle = 'Activate account?';
      confirmBody = confirmTarget.customer.full_name + ' will be able to log in again.';
      confirmButton = 'Activate';
    } else {
      confirmTitle = 'Deactivate account?';
      confirmBody =
        confirmTarget.customer.full_name +
        ' will not be able to log in. Their bookings are not deleted. You can activate the account again later.';
      confirmButton = 'Deactivate';
    }
  }



  return (
    <div className="p-6 space-y-6">

      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-navy-main">Customer Accounts</h1>
        <p className="text-sm text-ink-secondary mt-1">
          See customer accounts and deactivate an account when needed. Bookings are never deleted.
        </p>
      </div>



      {/* Messages */}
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



      {/* Search */}
      <input
        value={search}
        onChange={function (e) { setSearch(e.target.value); }}
        placeholder="Search by name or contact number"
        aria-label="Search customers"
        className="w-full max-w-sm border border-cloud-200 rounded-lg px-3 py-2 text-sm"
      />



      {/* Table */}
      <div className="bg-white rounded-xl shadow-sm border border-cloud-200 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-cloud-100 text-left text-ink-secondary">
            <tr>
              <th className="px-4 py-3 font-semibold">Name</th>
              <th className="px-4 py-3 font-semibold">Contact</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 font-semibold">Created</th>
              <th className="px-4 py-3 font-semibold text-right">Action</th>
            </tr>
          </thead>

          <tbody>
            {loading && (
              <tr>
                <td colSpan="5" className="px-4 py-6 text-center text-ink-muted">Loading…</td>
              </tr>
            )}

            {!loading && customers.length === 0 && (
              <tr>
                <td colSpan="5" className="px-4 py-6 text-center text-ink-muted">No customer accounts yet.</td>
              </tr>
            )}

            {!loading && customers.length > 0 && visibleCustomers.length === 0 && (
              <tr>
                <td colSpan="5" className="px-4 py-6 text-center text-ink-muted">No customer matches your search.</td>
              </tr>
            )}

            {visibleCustomers.map(function (customer) {
              return (
                <tr key={customer.id} className="border-t border-cloud-200">

                  <td className="px-4 py-3 font-medium text-ink-primary">{customer.full_name}</td>

                  <td className="px-4 py-3 text-ink-secondary">{customer.contact_number || '-'}</td>

                  <td className="px-4 py-3">
                    {customer.is_active ? (
                      <span className="text-xs font-semibold bg-emerald-100 text-emerald-700 rounded-full px-2.5 py-1">Active</span>
                    ) : (
                      <span className="text-xs font-semibold bg-rose-100 text-rose-700 rounded-full px-2.5 py-1">Deactivated</span>
                    )}
                  </td>

                  <td className="px-4 py-3 text-ink-secondary">{formatDate(customer.created_at)}</td>

                  <td className="px-4 py-3">
                    <div className="flex justify-end">
                      {customer.is_active ? (
                        <Button size="sm" variant="dangerOutline" onClick={function () { askConfirm(customer, false); }}>
                          Deactivate
                        </Button>
                      ) : (
                        <Button size="sm" variant="secondary" onClick={function () { askConfirm(customer, true); }}>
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



      {/* Confirm window */}
      {confirmTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-sm p-6 space-y-4">

            <h2 className="text-lg font-bold text-navy-main">{confirmTitle}</h2>
            <p className="text-sm text-ink-secondary">{confirmBody}</p>

            {confirmError && (
              <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">{confirmError}</p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="neutral" onClick={cancelConfirm}>Cancel</Button>
              <Button
                variant={confirmTarget.wantActive ? 'primary' : 'danger'}
                loading={working}
                onClick={runConfirmed}
              >
                {confirmButton}
              </Button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
