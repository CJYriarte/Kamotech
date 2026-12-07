import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { MessageSquare, Send, Search, CheckCircle2, StickyNote, Clock } from 'lucide-react';
import { supabase } from '../../services/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import Button from '../../components/common/Button';
import { formatPeso, formatDate } from '../../utils/packageHelpers';
// CHANGED (Messenger Phase 1)
import { MESSENGER_PAGE, messengerLink, buildInquiryMessage, buildPaymentMessage } from '../../utils/messenger';



/*
  FOLLOW-UPS PAGE (UC-5.2)
  Staff can follow up on two things:

  1. Inquiries that are not resolved yet.
     Two kinds of notes:
       - Message to customer -> the customer is notified
       - Internal note       -> only staff can see it

  2. Bookings that are not fully paid yet (pending, overdue or rejected
     installments). Staff save a follow-up note for each booking, for
     example "Called the customer, will pay on Friday".
     These notes go to the follow_up table. Only staff can read them.
*/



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



/*
  CHANGED (Messenger Phase 1)
  Two buttons: open the Messenger chat, and copy a ready message.
  The link is built only from our own page name, never from customer data.
*/
function MessengerButtons({ message, onCopy }) {
  const link = messengerLink(MESSENGER_PAGE);

  if (link === '') {
    return (
      <p className="text-[11px] text-ink-muted">
        Messenger is not set up yet. Add the Facebook Page name in utils/messenger.js.
      </p>
    );
  }

  return (
    <div className="flex flex-wrap gap-2">
      <a
        href={link}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center justify-center rounded-lg font-bold px-3 py-1.5 text-xs bg-sky-primary text-white hover:opacity-90"
      >
        Message on Messenger
      </a>

      <Button size="sm" variant="secondary" onClick={() => onCopy(message)}>Copy message</Button>
    </div>
  );
}



export default function AdminFollowUpsPage() {
  const { user } = useAuth();

  // CHANGED (UC-5.1): the Follow Up button of Booking Tracking sends us here with ?booking=<id>
  const [searchParams] = useSearchParams();
  const bookingFromLink = searchParams.get('booking') || '';

  // Which tab is open: 'inquiries' or 'bookings'
  // CHANGED (UC-5.1): open the bookings tab when we came from a booking
  const [tab, setTab] = useState(bookingFromLink ? 'bookings' : 'inquiries');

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
  const [unpaidRows, setUnpaidRows] = useState([]);
  const [overdueLoading, setOverdueLoading] = useState(true);

  // Follow-up notes of the bookings (from the follow_up table)
  const [bookingNotes, setBookingNotes] = useState([]);
  // CHANGED (UC-5.1): start with the booking from the link (it is only used to find a match in the list)
  const [selectedBookingId, setSelectedBookingId] = useState(bookingFromLink || null);
  const [bookingText, setBookingText] = useState('');
  const [bookingSaving, setBookingSaving] = useState(false);
  const [bookingNotice, setBookingNotice] = useState('');

  // CHANGED (Messenger Phase 1): small note after Copy message ('' = nothing to show)
  const [copyNote, setCopyNote] = useState('');



  // ---------- Loading data ----------

  async function loadInquiries() {
    setLoading(true);

    const result = await supabase
      .from('inquiries')
      .select('id, customer_id, subject, message, status, urgency, assigned_to, source, created_at, last_activity_at, resolved_at, customer:profiles!inquiries_customer_id_fkey(full_name, contact_number)')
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
      .select('id, inquiry_id, sender_id, message, is_follow_up, is_internal, created_at, profiles(full_name)')
      .eq('inquiry_id', inquiryId)
      .order('created_at', { ascending: true });

    if (result.error) {
      setError(result.error.message);
    } else {
      setMessages(result.data || []);
    }
  }



  async function loadUnpaid() {
    setOverdueLoading(true);

    // This marks installments that passed their due date as "overdue"
    await supabase.rpc('mark_overdue_installments');

    // Installments that still need payment: pending, overdue or rejected
    const result = await supabase
      .from('payment_installments')
      .select('id, amount_due, due_date, installment_number, status, bookings(id, booking_status, packages(title), customer:profiles!bookings_customer_id_fkey(full_name, contact_number))')
      .in('status', ['pending', 'overdue', 'rejected'])
      .order('due_date', { ascending: true });

    if (result.error) {
      setError(result.error.message);
      setUnpaidRows([]);
      setOverdueLoading(false);
      return;
    }

    const rows = result.data || [];
    setUnpaidRows(rows);

    // Load the follow-up notes of these bookings
    const bookingIds = [];

    rows.forEach(function (row) {
      if (row.bookings && !bookingIds.includes(row.bookings.id)) {
        bookingIds.push(row.bookings.id);
      }
    });

    await loadBookingNotes(bookingIds);

    setOverdueLoading(false);
  }



  // Get the follow-up notes for a list of bookings, with the staff names
  async function loadBookingNotes(bookingIds) {
    if (bookingIds.length === 0) {
      setBookingNotes([]);
      return;
    }

    const notesResult = await supabase
      .from('follow_up')
      .select('id, booking_id, staff_id, message, created_at')
      .in('booking_id', bookingIds)
      .order('created_at', { ascending: true });

    if (notesResult.error) {
      setError(notesResult.error.message);
      return;
    }

    const notes = notesResult.data || [];

    // Get the names of the staff who wrote the notes
    const staffIds = [];

    notes.forEach(function (note) {
      if (note.staff_id && !staffIds.includes(note.staff_id)) {
        staffIds.push(note.staff_id);
      }
    });

    let names = {};

    if (staffIds.length > 0) {
      const staffResult = await supabase.from('profiles').select('id, full_name').in('id', staffIds);

      (staffResult.data || []).forEach(function (person) {
        names[person.id] = person.full_name;
      });
    }

    setBookingNotes(notes.map(function (note) {
      return { ...note, staffName: names[note.staff_id] || 'Staff' };
    }));
  }



  // Runs once when the page opens
  useEffect(() => {
    loadInquiries();
    loadUnpaid();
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



  // Group the unpaid installments by booking (one card for each booking)
  const bookingMap = {};

  unpaidRows.forEach(function (row) {
    const booking = row.bookings;

    // Skip cancelled bookings. They do not need a payment follow-up.
    if (!booking || booking.booking_status === 'cancelled') return;

    let group = bookingMap[booking.id];

    if (!group) {
      group = {
        bookingId: booking.id,
        customerName: booking.customer ? booking.customer.full_name : 'Unknown',
        contactNumber: booking.customer ? booking.customer.contact_number : '',
        packageTitle: booking.packages ? booking.packages.title : '',
        totalDue: 0,
        count: 0,
        overdueCount: 0,
        oldestDue: row.due_date,
      };
      bookingMap[booking.id] = group;
    }

    group.totalDue = group.totalDue + Number(row.amount_due || 0);
    group.count = group.count + 1;
    if (row.status === 'overdue') group.overdueCount = group.overdueCount + 1;
    if (row.due_date < group.oldestDue) group.oldestDue = row.due_date;
  });

  // Overdue first, then the one that is waiting the longest
  const bookingGroups = Object.values(bookingMap).sort(function (a, b) {
    if ((a.overdueCount > 0) !== (b.overdueCount > 0)) {
      return a.overdueCount > 0 ? -1 : 1;
    }
    return a.oldestDue < b.oldestDue ? -1 : 1;
  });

  const selectedBooking = bookingGroups.find(function (g) {
    return g.bookingId === selectedBookingId;
  });

  const selectedBookingNotes = bookingNotes.filter(function (note) {
    return note.booking_id === selectedBookingId;
  });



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



  // Save a follow-up note for the selected booking
  async function saveBookingNote() {
    if (!bookingText.trim() || !selectedBooking) return;

    setBookingSaving(true);
    setError('');
    setBookingNotice('');

    const result = await supabase.from('follow_up').insert({
      booking_id: selectedBooking.bookingId,
      staff_id: user.id,
      message: bookingText.trim(),
      is_internal_note: false,
    });

    setBookingSaving(false);

    if (result.error) {
      setError(result.error.message);
      return;
    }

    setBookingText('');
    setBookingNotice('Follow-up note saved. Only staff can see it.');

    const bookingIds = Object.keys(bookingMap);
    loadBookingNotes(bookingIds);
  }



  // CHANGED (Messenger Phase 1): copy a ready message so staff can paste it in Messenger
  async function copyMessage(text) {
    setCopyNote('');

    try {
      await navigator.clipboard.writeText(text);
      setCopyNote('Message copied. Open Messenger and paste it.');
    } catch (err) {
      // Some browsers block copying. The staff can still write the message by hand.
      setCopyNote('Could not copy. Please select the text and copy it yourself.');
    }
  }



  function selectBooking(id) {
    setCopyNote('');
    setSelectedBookingId(id);
    setBookingText('');
    setBookingNotice('');
  }



  function selectInquiry(id) {
    setCopyNote('');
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
          Unpaid bookings ({bookingGroups.length})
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

                  {copyNote && <p className="text-[11px] text-ink-secondary text-right">{copyNote}</p>}

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-[11px] text-ink-muted">
                      {mode === 'customer' ? 'The customer gets a notification. The item stays open.' : 'No notification is sent.'}
                    </p>

                    {/* CHANGED (Messenger Phase 1): the Messenger buttons are at the bottom right, next to Save */}
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <MessengerButtons
                        message={buildInquiryMessage(selected.customer ? selected.customer.full_name : '', selected.subject)}
                        onCopy={copyMessage}
                      />

                      <Button onClick={saveEntry} loading={saving} disabled={isResolved || !text.trim()}>
                        <Send className="w-4 h-4 mr-1.5 inline" /> Save
                      </Button>
                    </div>
                  </div>

                </div>
              </>
            )}

          </div>
        </div>
      )}



      {/* ================= UNPAID BOOKINGS TAB ================= */}
      {tab === 'bookings' && (
        <div className="flex-1 flex flex-col lg:flex-row gap-4 min-h-0">

          {/* ----- Left side: bookings that are not fully paid ----- */}
          <div className="lg:w-96 bg-white border border-cyan-pale rounded-xl shadow-soft flex flex-col max-h-[75vh]">

            <div className="p-3 border-b border-cyan-pale">
              <p className="text-xs text-ink-secondary">
                Bookings with a pending, overdue or rejected installment. The oldest overdue comes first.
              </p>
            </div>

            <div className="flex-1 overflow-y-auto">

              {overdueLoading && <p className="p-4 text-sm text-ink-secondary">Loading…</p>}

              {/* CHANGED (UC-5.1): the booking from the link is not in the unpaid list */}
              {!overdueLoading && bookingFromLink && !selectedBooking && (
                <p className="p-4 text-xs text-ink-secondary bg-amber-50 border-b border-amber-200">
                  That booking has no unpaid installment to follow up right now.
                </p>
              )}

              {!overdueLoading && bookingGroups.length === 0 && (
                <p className="p-4 text-sm text-ink-secondary">No bookings need a payment follow-up right now.</p>
              )}

              {!overdueLoading && bookingGroups.map((group) => {
                const days = daysOverdue(group.oldestDue);

                return (
                  <button
                    key={group.bookingId}
                    onClick={() => selectBooking(group.bookingId)}
                    className={'w-full text-left px-4 py-3 border-b border-cyan-pale hover:bg-cloud-50 transition-colors ' + (selectedBookingId === group.bookingId ? 'bg-sky-50 border-l-4 border-l-sky-primary' : '')}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-navy-main">{group.customerName || 'Unknown'}</p>

                      {group.overdueCount > 0 ? (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 shrink-0">
                          Overdue {days} {days === 1 ? 'day' : 'days'}
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 shrink-0">
                          Not paid yet
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-ink-secondary mt-0.5">{group.packageTitle || '—'}</p>

                    <p className="text-xs text-ink-muted mt-1">
                      {group.count} {group.count === 1 ? 'installment' : 'installments'} • {formatPeso(group.totalDue)} • oldest due {formatDate(group.oldestDue)}
                    </p>
                  </button>
                );
              })}

            </div>
          </div>



          {/* ----- Right side: follow-up notes of the booking ----- */}
          <div className="flex-1 bg-white border border-cyan-pale rounded-xl shadow-soft flex flex-col overflow-hidden min-h-[420px] max-h-[75vh]">

            {!selectedBooking && (
              <div className="flex-1 flex items-center justify-center text-ink-muted text-sm p-6">
                <div className="text-center">
                  <MessageSquare className="w-8 h-8 mx-auto mb-2 text-cyan-pale" />
                  Select a booking to see its follow-up notes and add one.
                </div>
              </div>
            )}

            {selectedBooking && (
              <>
                <div className="p-5 border-b border-cyan-pale">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="font-bold text-navy-main">{selectedBooking.customerName || 'Unknown'}</h2>

                      <p className="text-xs text-ink-muted">
                        {selectedBooking.contactNumber ? selectedBooking.contactNumber : 'No contact number'}
                        {selectedBooking.packageTitle ? ' • ' + selectedBooking.packageTitle : ''}
                      </p>

                      <p className="text-sm text-ink-primary mt-1">
                        Amount not yet paid: <span className="font-semibold">{formatPeso(selectedBooking.totalDue)}</span>
                      </p>
                    </div>

                    <Link to="/admin/bookings" className="text-xs font-semibold text-sky-primary hover:underline">
                      Open Booking Tracking
                    </Link>
                  </div>
                </div>



                <div className="flex-1 overflow-y-auto p-5 space-y-3">

                  {selectedBookingNotes.length === 0 && (
                    <p className="text-sm text-ink-muted">No follow-up notes for this booking yet.</p>
                  )}

                  {selectedBookingNotes.map((note) => (
                    <div key={note.id} className="bg-cloud-50 border border-cyan-pale rounded-xl px-4 py-3">
                      <p className="text-sm text-navy-main whitespace-pre-line">{note.message}</p>
                      <p className="text-[10px] text-ink-muted mt-1">
                        {note.staffName} • {formatDateTime(note.created_at)}
                      </p>
                    </div>
                  ))}

                </div>



                <div className="p-4 border-t border-cyan-pale space-y-3">

                  {bookingNotice && (
                    <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">{bookingNotice}</p>
                  )}

                  <textarea
                    value={bookingText}
                    onChange={(e) => setBookingText(e.target.value)}
                    rows={3}
                    disabled={bookingSaving}
                    placeholder="Write what you did, for example: Called the customer, will pay on Friday."
                    className="w-full px-4 py-3 rounded-xl bg-cloud-50 border border-cyan-pale text-sm text-navy-main placeholder-ink-muted focus:outline-none focus:ring-2 focus:ring-sky-primary disabled:opacity-60"
                  />

                  {copyNote && <p className="text-[11px] text-ink-secondary text-right">{copyNote}</p>}

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-[11px] text-ink-muted">Only staff can see this note. The customer is not notified.</p>

                    {/* CHANGED (Messenger Phase 1): the Messenger buttons are at the bottom right, next to Save note */}
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <MessengerButtons
                        message={buildPaymentMessage(selectedBooking.customerName, selectedBooking.packageTitle, formatPeso(selectedBooking.totalDue), formatDate(selectedBooking.oldestDue))}
                        onCopy={copyMessage}
                      />

                      <Button onClick={saveBookingNote} loading={bookingSaving} disabled={!bookingText.trim()}>
                        <Send className="w-4 h-4 mr-1.5 inline" /> Save note
                      </Button>
                    </div>
                  </div>

                </div>
              </>
            )}

          </div>
        </div>
      )}

    </div>
  );
}
