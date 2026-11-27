import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageSquare, Send, Search, CheckCircle2, StickyNote, Clock, AlertCircle } from 'lucide-react';
import { supabase } from '../../services/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import Button from '../../components/common/Button';
import { formatPeso, formatDate } from '../../utils/packageHelpers';



// FOLLOW-UPS PAGE
// Staff can follow up on inquiries that are not resolved yet.
// Two kinds of notes:
//   1. Message to customer  -> the customer is notified
//   2. Internal note        -> only staff can see it



// Colors for the badges
const URGENCY_COLORS = {
  urgent: 'bg-rose-100 text-rose-700',
  new: 'bg-sky-100 text-sky-700',
  done: 'bg-emerald-100 text-emerald-700',
};

const STATUS_COLORS = {
  open: 'bg-amber-100 text-amber-700',
  in_progress: 'bg-sky-100 text-sky-700',
  resolved: 'bg-emerald-100 text-emerald-700',
};

// Buttons used to filter the list
const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'urgent', label: 'Urgent' },
  { key: 'unassigned', label: 'Unassigned' },
  { key: 'mine', label: 'Assigned to me' },
];



// Shows a full timestamp in a readable way, for example "Nov 20, 2026, 3:05 PM"
function formatDateTime(value) {
  if (!value) return '';

  return new Date(value).toLocaleString('en-PH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}



// Shows how long ago something happened, for example "3 days ago"
function timeAgo(value) {
  if (!value) return '';

  const msPerDay = 24 * 60 * 60 * 1000;
  const days = Math.floor((Date.now() - new Date(value).getTime()) / msPerDay);

  if (days <= 0) return 'Today';
  if (days === 1) return '1 day ago';
  return days + ' days ago';
}



// Number of days between a due date (YYYY-MM-DD) and today
function daysOverdue(dueDate) {
  const msPerDay = 24 * 60 * 60 * 1000;
  const days = Math.floor((Date.now() - new Date(dueDate).getTime()) / msPerDay);

  if (days < 0) return 0;
  return days;
}



export default function AdminFollowUpsPage() {
  const { user } = useAuth();

  // Which tab is open: 'inquiries' or 'bookings'
  const [tab, setTab] = useState('inquiries');

  // Inquiries
  const [inquiries, setInquiries] = useState([]);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Search and filters
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [showResolved, setShowResolved] = useState(false);

  // The inquiry that is open on the right side
  const [selectedId, setSelectedId] = useState(null);

  // 'customer' = message to the customer, 'internal' = staff note
  const [mode, setMode] = useState('customer');
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);

  // Unpaid bookings
  const [overdue, setOverdue] = useState([]);
  const [overdueLoading, setOverdueLoading] = useState(true);



  // ---------- Loading data ----------

  async function loadInquiries() {
    setLoading(true);

    const result = await supabase
      .from('inquiries')
      .select('*, customer:profiles!inquiries_customer_id_fkey(full_name, contact_number)')
      .order('created_at', { ascending: true });

    if (result.error) {
      setError(result.error.message);
    } else {
      setInquiries(result.data || []);
    }

    setLoading(false);
  }



  async function loadMessages(inquiryId) {
    const result = await supabase
      .from('inquiry_messages')
      .select('*, profiles(full_name)')
      .eq('inquiry_id', inquiryId)
      .order('created_at', { ascending: true });

    if (result.error) {
      setError(result.error.message);
    } else {
      setMessages(result.data || []);
    }
  }



  async function loadOverdue() {
    setOverdueLoading(true);

    // This marks installments that passed their due date as "overdue"
    await supabase.rpc('mark_overdue_installments');

    const result = await supabase
      .from('payment_installments')
      .select('id, amount_due, due_date, installment_number, bookings(id, packages(title), customer:profiles!bookings_customer_id_fkey(full_name, contact_number))')
      .eq('status', 'overdue')
      .order('due_date', { ascending: true });

    setOverdue(result.data || []);
    setOverdueLoading(false);
  }



  // Runs once when the page opens
  useEffect(() => {
    loadInquiries();
    loadOverdue();
  }, []);



  // Runs every time a different inquiry is selected
  useEffect(() => {
    if (selectedId) {
      loadMessages(selectedId);
    } else {
      setMessages([]);
    }
  }, [selectedId]);



  // ---------- Working out what to show ----------

  const unresolvedCount = inquiries.filter(function (i) {
    return i.status !== 'resolved';
  }).length;

  const searchText = search.trim().toLowerCase();

  // Start with all inquiries, then remove the ones that do not match
  let visible = inquiries.filter(function (inq) {
    if (!showResolved && inq.status === 'resolved') return false;

    if (filter === 'urgent' && inq.urgency !== 'urgent') return false;
    if (filter === 'unassigned' && inq.assigned_to) return false;
    if (filter === 'mine' && inq.assigned_to !== user.id) return false;

    if (searchText) {
      const name = ((inq.customer && inq.customer.full_name) || '').toLowerCase();
      const subject = (inq.subject || '').toLowerCase();
      const message = (inq.message || '').toLowerCase();

      const found = name.includes(searchText) || subject.includes(searchText) || message.includes(searchText);
      if (!found) return false;
    }

    return true;
  });

  // The one waiting the longest goes first
  visible = visible.sort(function (a, b) {
    const timeA = new Date(a.last_activity_at || a.created_at).getTime();
    const timeB = new Date(b.last_activity_at || b.created_at).getTime();
    return timeA - timeB;
  });

  // Group the list by customer, so the same name is not repeated for every inquiry
  const groups = [];

  visible.forEach(function (inq) {
    let group = groups.find(function (g) {
      return g.customerId === inq.customer_id;
    });

    if (!group) {
      group = {
        customerId: inq.customer_id,
        name: inq.customer ? inq.customer.full_name : 'Unknown',
        items: [],
      };
      groups.push(group);
    }

    group.items.push(inq);
  });



  const selected = inquiries.find(function (i) {
    return i.id === selectedId;
  });

  const isResolved = selected ? selected.status === 'resolved' : false;



  // ---------- Actions ----------

  // Updates one inquiry. Returns true if it worked.
  async function updateInquiry(id, changes) {
    setError('');

    const result = await supabase.from('inquiries').update(changes).eq('id', id).select('id');

    if (result.error) {
      setError(result.error.message);
      return false;
    }

    // If no row came back, the database blocked the change (permission)
    if (!result.data || result.data.length === 0) {
      setError('Nothing was saved. Your role may not be allowed to change this inquiry.');
      return false;
    }

    return true;
  }



  async function assignToMe() {
    const ok = await updateInquiry(selected.id, { assigned_to: user.id });
    if (ok) loadInquiries();
  }



  async function saveEntry() {
    if (!text.trim() || !selected) return;

    setSaving(true);
    setError('');
    setNotice('');

    // 1. Save the message
    const insertResult = await supabase.from('inquiry_messages').insert({
      inquiry_id: selected.id,
      sender_id: user.id,
      sender_type: 'csr',
      message: text.trim(),
      is_follow_up: mode === 'customer',
      is_internal: mode === 'internal',
    });

    if (insertResult.error) {
      setSaving(false);
      setError(insertResult.error.message);
      return;
    }

    // 2. Update the inquiry: new last activity, and "open" becomes "in progress"
    const changes = { last_activity_at: new Date().toISOString() };
    if (selected.status === 'open') {
      changes.status = 'in_progress';
    }
    await updateInquiry(selected.id, changes);

    // 3. Clear the box and refresh
    setSaving(false);
    setText('');

    if (mode === 'customer') {
      setNotice('Follow-up saved. The customer has been notified.');
    } else {
      setNotice('Internal note saved. The customer cannot see it.');
    }

    loadMessages(selected.id);
    loadInquiries();
  }



  async function markResolved() {
    setNotice('');

    const ok = await updateInquiry(selected.id, {
      status: 'resolved',
      resolved_at: new Date().toISOString(),
    });

    if (ok) {
      setNotice('Marked as resolved.');
      loadInquiries();
    }
  }



  async function reopen() {
    setNotice('');

    const ok = await updateInquiry(selected.id, { status: 'in_progress', resolved_at: null });
    if (ok) loadInquiries();
  }



  function selectInquiry(id) {
    setSelectedId(id);
    setNotice('');
    setText('');
  }



  // ---------- What the page looks like ----------

  return (
    <div className="p-6 flex flex-col min-h-screen">

      <div className="mb-4">
        <h1 className="text-2xl font-bold text-navy-main">Follow-Ups</h1>
        <p className="text-ink-secondary text-sm">Keep unresolved inquiries and unpaid bookings moving until they are settled.</p>
      </div>



      {/* Tabs */}
      <div className="flex gap-2 mb-4">
        <button
          onClick={() => setTab('inquiries')}
          className={'px-4 py-2 rounded-lg text-sm font-semibold ' + (tab === 'inquiries' ? 'bg-sky-primary text-white' : 'bg-white border border-cyan-pale text-ink-secondary hover:border-sky-primary')}
        >
          Inquiries ({unresolvedCount})
        </button>

        <button
          onClick={() => setTab('bookings')}
          className={'px-4 py-2 rounded-lg text-sm font-semibold ' + (tab === 'bookings' ? 'bg-sky-primary text-white' : 'bg-white border border-cyan-pale text-ink-secondary hover:border-sky-primary')}
        >
          Unpaid bookings ({overdue.length})
        </button>
      </div>



      {error && (
        <p className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 mb-4">{error}</p>
      )}



      {/* ================= INQUIRIES TAB ================= */}
      {tab === 'inquiries' && (
        <div className="flex-1 flex flex-col lg:flex-row gap-4 min-h-0">

          {/* ----- Left side: the list ----- */}
          <div className="lg:w-96 bg-white border border-cyan-pale rounded-xl shadow-soft flex flex-col max-h-[75vh]">

            <div className="p-3 border-b border-cyan-pale space-y-2">

              <div className="relative">
                <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search customer or subject"
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-cyan-pale text-sm focus:outline-none focus:ring-2 focus:ring-sky-primary"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {FILTERS.map((f) => (
                  <button
                    key={f.key}
                    onClick={() => setFilter(f.key)}
                    className={'px-2.5 py-1 rounded-full text-[11px] font-semibold ' + (filter === f.key ? 'bg-sky-primary text-white' : 'bg-cloud-100 text-ink-secondary hover:bg-cloud-200')}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <label className="flex items-center gap-2 text-xs text-ink-secondary cursor-pointer">
                <input type="checkbox" checked={showResolved} onChange={(e) => setShowResolved(e.target.checked)} />
                Include resolved
              </label>

            </div>



            <div className="flex-1 overflow-y-auto">

              {loading && <p className="p-4 text-sm text-ink-secondary">Loading…</p>}

              {!loading && visible.length === 0 && (
                <p className="p-4 text-sm text-ink-secondary">
                  {unresolvedCount === 0 ? 'Nothing is waiting for a follow-up right now.' : 'No inquiries match this filter.'}
                </p>
              )}

              {!loading && groups.map((group) => (
                <div key={group.customerId}>

                  {/* Customer name, shown once */}
                  <div className="px-4 py-2 bg-cloud-100 border-b border-cyan-pale flex items-center justify-between">
                    <span className="text-xs font-bold text-navy-main">{group.name}</span>
                    <span className="text-[10px] text-ink-muted">
                      {group.items.length} {group.items.length === 1 ? 'inquiry' : 'inquiries'}
                    </span>
                  </div>

                  {group.items.map((inq) => (
                    <button
                      key={inq.id}
                      onClick={() => selectInquiry(inq.id)}
                      className={'w-full text-left px-4 py-3 border-b border-cyan-pale hover:bg-cloud-50 transition-colors ' + (selectedId === inq.id ? 'bg-sky-50 border-l-4 border-l-sky-primary' : '')}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm text-ink-primary line-clamp-2">{inq.subject || inq.message}</p>

                        {inq.urgency && (
                          <span className={'text-[10px] font-bold px-2 py-0.5 rounded-full uppercase shrink-0 ' + (URGENCY_COLORS[inq.urgency] || '')}>
                            {inq.urgency}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 mt-1.5">
                        <span className={'text-[10px] font-semibold px-2 py-0.5 rounded-full capitalize ' + (STATUS_COLORS[inq.status] || 'bg-cloud-100 text-ink-muted')}>
                          {(inq.status || '').replace('_', ' ')}
                        </span>

                        <span className="text-[10px] text-ink-muted inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" /> {timeAgo(inq.last_activity_at || inq.created_at)}
                        </span>
                      </div>
                    </button>
                  ))}

                </div>
              ))}

            </div>
          </div>



          {/* ----- Right side: the conversation ----- */}
          <div className="flex-1 bg-white border border-cyan-pale rounded-xl shadow-soft flex flex-col overflow-hidden min-h-[420px] max-h-[75vh]">

            {!selected && (
              <div className="flex-1 flex items-center justify-center text-ink-muted text-sm p-6">
                <div className="text-center">
                  <MessageSquare className="w-8 h-8 mx-auto mb-2 text-cyan-pale" />
                  Select an inquiry to see its history and add a follow-up.
                </div>
              </div>
            )}

            {selected && (
              <>
                {/* Header */}
                <div className="p-5 border-b border-cyan-pale">
                  <div className="flex flex-wrap items-start justify-between gap-3">

                    <div>
                      <h2 className="font-bold text-navy-main">{selected.customer ? selected.customer.full_name : 'Unknown'}</h2>

                      <p className="text-xs text-ink-muted">
                        {selected.customer && selected.customer.contact_number ? selected.customer.contact_number : 'No contact number'}
                        {selected.source ? ' • via ' + selected.source : ''}
                        {' • last activity ' + formatDateTime(selected.last_activity_at || selected.created_at)}
                      </p>

                      {selected.subject && <p className="text-sm font-semibold text-ink-primary mt-1">{selected.subject}</p>}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {!selected.assigned_to && !isResolved && (
                        <Button variant="secondary" size="sm" onClick={assignToMe}>Assign to me</Button>
                      )}

                      {isResolved && (
                        <Button variant="secondary" size="sm" onClick={reopen}>Reopen</Button>
                      )}

                      {!isResolved && (
                        <Button size="sm" onClick={markResolved}>
                          <CheckCircle2 className="w-4 h-4 mr-1.5 inline" /> Mark resolved
                        </Button>
                      )}
                    </div>

                  </div>

                  {isResolved && (
                    <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 mt-3">
                      This inquiry is already resolved. Reopen it to add a follow-up.
                    </p>
                  )}
                </div>



                {/* Conversation */}
                <div className="flex-1 overflow-y-auto p-5 space-y-3">

                  {/* The customer's first message */}
                  <div className="flex justify-start">
                    <div className="max-w-[80%] bg-cloud-50 border border-cyan-pale rounded-2xl rounded-bl-sm px-4 py-3">
                      <p className="text-sm text-navy-main whitespace-pre-line">{selected.message}</p>
                      <p className="text-[10px] text-ink-muted mt-1">
                        {selected.customer ? selected.customer.full_name : 'Customer'} • original inquiry • {formatDateTime(selected.created_at)}
                      </p>
                    </div>
                  </div>

                  {messages.map((msg) => {
                    const fromCustomer = msg.sender_id === selected.customer_id;
                    const isNote = msg.is_internal;

                    // Choose the colors of this message bubble
                    let bubbleStyle = 'bg-sky-primary text-white rounded-br-sm';
                    let footerStyle = 'text-white/70';

                    if (isNote) {
                      bubbleStyle = 'bg-amber-50 border border-amber-200 text-amber-900 rounded-br-sm';
                      footerStyle = 'text-ink-muted';
                    } else if (fromCustomer) {
                      bubbleStyle = 'bg-cloud-50 border border-cyan-pale text-navy-main rounded-bl-sm';
                      footerStyle = 'text-ink-muted';
                    }

                    return (
                      <div key={msg.id} className={'flex ' + (fromCustomer ? 'justify-start' : 'justify-end')}>
                        <div className={'max-w-[80%] px-4 py-3 rounded-2xl text-sm ' + bubbleStyle}>

                          {isNote && (
                            <p className="text-[10px] font-bold uppercase tracking-wide mb-1 inline-flex items-center gap-1">
                              <StickyNote className="w-3 h-3" /> Internal note
                            </p>
                          )}

                          <p className="whitespace-pre-line">{msg.message}</p>

                          <p className={'text-[10px] mt-1 ' + footerStyle}>
                            {msg.profiles ? msg.profiles.full_name : 'Staff'}
                            {msg.is_follow_up ? ' • follow-up' : ''}
                            {' • ' + formatDateTime(msg.created_at)}
                          </p>

                        </div>
                      </div>
                    );
                  })}

                </div>



                {/* Write a follow-up */}
                <div className="p-4 border-t border-cyan-pale space-y-3">

                  {notice && (
                    <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">{notice}</p>
                  )}

                  <div className="inline-flex rounded-lg border border-cyan-pale overflow-hidden text-xs font-semibold">
                    <button
                      onClick={() => setMode('customer')}
                      className={'px-3 py-1.5 ' + (mode === 'customer' ? 'bg-sky-primary text-white' : 'bg-white text-ink-secondary')}
                    >
                      Message to customer
                    </button>

                    <button
                      onClick={() => setMode('internal')}
                      className={'px-3 py-1.5 ' + (mode === 'internal' ? 'bg-amber-500 text-white' : 'bg-white text-ink-secondary')}
                    >
                      Internal note
                    </button>
                  </div>

                  <textarea
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    rows={3}
                    disabled={isResolved || saving}
                    placeholder={mode === 'customer' ? 'Write a follow-up for the customer…' : 'Write a note for staff only. The customer will not see it.'}
                    className="w-full px-4 py-3 rounded-xl bg-cloud-50 border border-cyan-pale text-sm text-navy-main placeholder-ink-muted focus:outline-none focus:ring-2 focus:ring-sky-primary disabled:opacity-60"
                  />

                  <div className="flex items-center justify-between gap-3">
                    <p className="text-[11px] text-ink-muted">
                      {mode === 'customer' ? 'The customer gets a notification. The item stays open.' : 'No notification is sent.'}
                    </p>

                    <Button onClick={saveEntry} loading={saving} disabled={isResolved || !text.trim()}>
                      <Send className="w-4 h-4 mr-1.5 inline" /> Save
                    </Button>
                  </div>

                </div>
              </>
            )}

          </div>
        </div>
      )}



      {/* ================= UNPAID BOOKINGS TAB ================= */}
      {tab === 'bookings' && (
        <div className="space-y-3">

          <div className="flex items-start gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>
              These bookings have an installment past its due date. For now you can see who to contact and open the booking.
              Saving follow-up notes on a booking needs a new database table (planned with the ERD update).
            </span>
          </div>

          <div className="bg-white rounded-xl border border-cyan-pale shadow-soft overflow-x-auto">

            {overdueLoading && <p className="p-6 text-sm text-ink-secondary">Loading…</p>}

            {!overdueLoading && overdue.length === 0 && (
              <p className="p-6 text-sm text-ink-secondary">No bookings need a payment follow-up right now.</p>
            )}

            {!overdueLoading && overdue.length > 0 && (
              <table className="w-full text-sm">
                <thead className="bg-cloud-100 text-ink-secondary text-left">
                  <tr>
                    <th className="px-4 py-3 font-medium">Customer</th>
                    <th className="px-4 py-3 font-medium">Package</th>
                    <th className="px-4 py-3 font-medium">Installment</th>
                    <th className="px-4 py-3 font-medium">Amount due</th>
                    <th className="px-4 py-3 font-medium">Due date</th>
                    <th className="px-4 py-3 font-medium">Overdue</th>
                    <th className="px-4 py-3 font-medium"></th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-cyan-pale">
                  {overdue.map((row) => {
                    const booking = row.bookings || {};
                    const customer = booking.customer || {};
                    const packageInfo = booking.packages || {};
                    const days = daysOverdue(row.due_date);

                    return (
                      <tr key={row.id}>
                        <td className="px-4 py-3">
                          <p className="font-medium text-navy-main">{customer.full_name || '—'}</p>
                          <p className="text-xs text-ink-muted">{customer.contact_number || 'No contact number'}</p>
                        </td>
                        <td className="px-4 py-3 text-ink-secondary">{packageInfo.title || '—'}</td>
                        <td className="px-4 py-3 text-ink-secondary">#{row.installment_number}</td>
                        <td className="px-4 py-3 font-semibold text-navy-main">{formatPeso(row.amount_due)}</td>
                        <td className="px-4 py-3 text-ink-secondary">{formatDate(row.due_date)}</td>
                        <td className="px-4 py-3">
                          <span className="text-xs font-semibold px-2 py-1 rounded-full bg-rose-100 text-rose-700">
                            {days} {days === 1 ? 'day' : 'days'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Link to="/admin/bookings" className="text-xs font-semibold text-sky-primary hover:underline">Open Booking Tracking</Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}

          </div>
        </div>
      )}

    </div>
  );
}