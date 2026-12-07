import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageSquare, Send } from 'lucide-react';
import { supabase } from '../../services/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import Button from '../../components/common/Button';
import { formatDate } from '../../utils/packageHelpers';



/*
  INQUIRIES PAGE (UC-4.7 Handle Customer Inquiries and Escalations)

  Flow of this page:
  1. The queue shows the inquiries that need a person (customer, question, waiting time).
  2. A CSR clicks "Accept". The database row is changed ONLY if nobody accepted it yet.
     If another CSR was faster, we tell the CSR and refresh the list.
  3. After accepting, the CSR sees the question, the old messages and the related
     booking or package, then writes a reply.
  4. The CSR marks it resolved, or keeps it open and goes to Follow-Ups.
  An Admin can open and reply to any inquiry (oversight).

*/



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

// The tabs above the list
const TABS = [
  { key: 'pending', label: 'Waiting' },
  { key: 'mine', label: 'Mine' },
  { key: 'all', label: 'All open' },
  { key: 'resolved', label: 'Resolved' },
];

// The most characters allowed in one reply
const MAX_REPLY_LENGTH = 1000;



// Shows how long ago something happened, for example "3 days ago"
function timeAgo(value) {
  if (!value) return '';

  const minutes = Math.floor((Date.now() - new Date(value).getTime()) / 60000);

  if (minutes < 1) return 'Just now';
  if (minutes < 60) return minutes + ' min ago';

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours + ' hr ago';

  const days = Math.floor(hours / 24);
  if (days === 1) return '1 day ago';
  return days + ' days ago';
}



export default function AdminInquiriesPage() {
  const { user, profile } = useAuth();

  const isAdmin = profile ? profile.role === 'admin' : false;

  const [inquiries, setInquiries] = useState([]);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [tab, setTab] = useState('pending');
  const [selectedId, setSelectedId] = useState(null);

  // The booking and package linked to the selected inquiry (can be empty)
  const [relatedBooking, setRelatedBooking] = useState(null);
  const [relatedPackage, setRelatedPackage] = useState(null);

  const [replyText, setReplyText] = useState('');
  const [busy, setBusy] = useState(false);



  // ---------- Loading data ----------

  async function loadInquiries() {
    setLoading(true);
    setLoadFailed(false);

    const result = await supabase
      .from('inquiries')
      .select('id, customer_id, subject, message, status, urgency, source, type, package_id, booking_id, assigned_to, is_escalated, escalation_reason, accepted_at, created_at, last_activity_at, resolved_at, customer:profiles!inquiries_customer_id_fkey(full_name, contact_number)')
      .order('created_at', { ascending: true });

    if (result.error) {
      // The real message stays out of the screen (Security Doc #6)
      setError('The inquiries could not be loaded. Please try again.');
      setLoadFailed(true);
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
      setError('The messages could not be loaded. Please try again.');
    } else {
      setMessages(result.data || []);
    }
  }



  // Get the booking and the package that this inquiry is about (if any)
  async function loadRelated(inquiry) {
    setRelatedBooking(null);
    setRelatedPackage(null);

    if (inquiry.booking_id) {
      const bookingResult = await supabase
        .from('bookings')
        .select('id, reference_no, travel_date, booking_status, packages(title)')
        .eq('id', inquiry.booking_id)
        .maybeSingle();

      if (!bookingResult.error && bookingResult.data) {
        setRelatedBooking(bookingResult.data);
      }
    }

    if (inquiry.package_id) {
      const packageResult = await supabase
        .from('packages')
        .select('id, title, destination')
        .eq('id', inquiry.package_id)
        .maybeSingle();

      if (!packageResult.error && packageResult.data) {
        setRelatedPackage(packageResult.data);
      }
    }
  }



  // The Retry button: clear the old error first, so it does not stay after a good load
  function retryLoad() {
    setError('');
    loadInquiries();
  }



  // Runs once when the page opens
  useEffect(() => {
    loadInquiries();
  }, []);



  // ---------- Working out what to show ----------

  const selected = inquiries.find(function (i) {
    return i.id === selectedId;
  });

  const isResolved = selected ? selected.status === 'resolved' : false;
  const isMine = selected ? selected.assigned_to === user.id : false;
  const isUnassigned = selected ? !selected.assigned_to : false;

  // A CSR may reply only to an inquiry that is accepted by this CSR. An Admin may reply to any.
  const canReply = selected && !isResolved && (isMine || isAdmin);

  const waitingCount = inquiries.filter(function (i) {
    return i.status !== 'resolved' && !i.assigned_to;
  }).length;

  let visible = inquiries.filter(function (i) {
    if (tab === 'pending') return i.status !== 'resolved' && !i.assigned_to;
    if (tab === 'mine') return i.status !== 'resolved' && i.assigned_to === user.id;
    if (tab === 'resolved') return i.status === 'resolved';
    return i.status !== 'resolved';
  });

  // The one waiting the longest goes first
  visible = visible.sort(function (a, b) {
    const timeA = new Date(a.last_activity_at || a.created_at).getTime();
    const timeB = new Date(b.last_activity_at || b.created_at).getTime();
    return timeA - timeB;
  });



  // ---------- Actions ----------

  function selectInquiry(inquiry) {
    setSelectedId(inquiry.id);
    setReplyText('');
    setNotice('');
    setMessages([]);
    loadMessages(inquiry.id);
    loadRelated(inquiry);
  }



  /*
    Accept an inquiry.
    The ".is('assigned_to', null)" part makes the database change the row ONLY when
    nobody has accepted it yet. If two CSRs click at the same time, only one wins.
  */
  async function acceptInquiry() {
    if (!selected || busy) return;

    setBusy(true);
    setError('');
    setNotice('');

    const now = new Date().toISOString();

    const result = await supabase
      .from('inquiries')
      .update({
        assigned_to: user.id,
        accepted_at: now,
        status: 'in_progress',
        last_activity_at: now,
      })
      .eq('id', selected.id)
      .is('assigned_to', null)
      .select('id');

    if (result.error) {
      setBusy(false);
      setError('The inquiry could not be accepted. Please try again.');
      return;
    }

    // No row came back: somebody else accepted it first (or the database refused)
    if (!result.data || result.data.length === 0) {
      setBusy(false);
      setNotice('This inquiry was already accepted by another staff member.');
      loadInquiries();
      return;
    }

    // Tell the customer that a CSR has joined. This message also notifies the customer.
    const joinResult = await supabase.from('inquiry_messages').insert({
      inquiry_id: selected.id,
      sender_id: user.id,
      sender_type: 'csr',
      message: 'A SkySurfers staff member has joined your inquiry and will reply soon.',
      is_follow_up: false,
      is_internal: false,
    });

    setBusy(false);

    if (joinResult.error) {
      setNotice('Accepted, but the customer could not be told that you joined. You can still reply.');
    } else {
      setNotice('Accepted. The customer was told that a staff member has joined.');
    }

    loadInquiries();
    loadMessages(selected.id);
  }



  async function sendReply() {
    const text = replyText.trim();

    if (!text || !selected || !canReply || busy) return;

    if (text.length > MAX_REPLY_LENGTH) {
      setError('The reply is too long. Please keep it under ' + MAX_REPLY_LENGTH + ' characters.');
      return;
    }

    setBusy(true);
    setError('');
    setNotice('');

    const result = await supabase.from('inquiry_messages').insert({
      inquiry_id: selected.id,
      sender_id: user.id,
      sender_type: 'csr',
      message: text,
      is_follow_up: false,
      is_internal: false,
    });

    if (result.error) {
      setBusy(false);
      setError('The reply could not be sent. Please try again.');
      return;
    }

    // Save the new activity time
    await supabase
      .from('inquiries')
      .update({ last_activity_at: new Date().toISOString() })
      .eq('id', selected.id);

    setBusy(false);
    setReplyText('');
    setNotice('Reply sent. The customer was notified.');

    loadMessages(selected.id);
    loadInquiries();
  }



  async function markResolved() {
    if (!selected || busy) return;

    setBusy(true);
    setError('');
    setNotice('');

    const result = await supabase
      .from('inquiries')
      .update({ status: 'resolved', resolved_at: new Date().toISOString() })
      .eq('id', selected.id)
      .select('id');

    setBusy(false);

    if (result.error || !result.data || result.data.length === 0) {
      setError('The inquiry could not be closed. Your role may not be allowed to change it.');
      return;
    }

    setNotice('Marked as resolved. The conversation is saved.');
    loadInquiries();
  }



  async function reopen() {
    if (!selected || busy) return;

    setBusy(true);
    setError('');
    setNotice('');

    const result = await supabase
      .from('inquiries')
      .update({ status: 'in_progress', resolved_at: null })
      .eq('id', selected.id)
      .select('id');

    setBusy(false);

    if (result.error || !result.data || result.data.length === 0) {
      setError('The inquiry could not be reopened. Your role may not be allowed to change it.');
      return;
    }

    loadInquiries();
  }



  // ---------- What the page looks like ----------

  return (
    <div className="p-6 flex flex-col min-h-screen">

      <div className="mb-4">
        <h1 className="text-2xl font-bold text-navy-main">Inquiries</h1>
        <p className="text-ink-secondary text-sm">Accept an inquiry, reply to the customer and close it when it is solved.</p>
      </div>



      <div className="flex flex-wrap gap-2 mb-4">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={'px-3 py-1.5 rounded-lg text-xs font-semibold ' + (tab === t.key ? 'bg-sky-primary text-white' : 'bg-white border border-cyan-pale text-ink-secondary hover:border-sky-primary')}
          >
            {t.label}{t.key === 'pending' ? ' (' + waitingCount + ')' : ''}
          </button>
        ))}
      </div>



      {error && (
        <p className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 mb-4">{error}</p>
      )}



      <div className="flex-1 flex flex-col lg:flex-row gap-4 min-h-0">

        {/* ----- Left side: the queue ----- */}
        <div className="lg:w-96 bg-white border border-cyan-pale rounded-xl shadow-soft overflow-y-auto max-h-[75vh]">

          {loading && <p className="p-4 text-sm text-ink-secondary">Loading…</p>}

          {!loading && loadFailed && (
            <div className="p-4 text-sm text-ink-secondary">
              <p className="mb-3">The inquiries could not be loaded.</p>
              <Button size="sm" onClick={retryLoad}>Retry</Button>
            </div>
          )}

          {!loading && !loadFailed && visible.length === 0 && (
            <p className="p-4 text-sm text-ink-secondary">
              {tab === 'pending' ? 'Nothing is waiting right now.' : 'No inquiries in this tab.'}
            </p>
          )}

          {!loading && !loadFailed && visible.map((inq) => (
            <button
              key={inq.id}
              onClick={() => selectInquiry(inq)}
              className={'w-full text-left p-4 border-b border-cyan-pale hover:bg-cloud-50 transition-colors ' + (selectedId === inq.id ? 'bg-sky-50 border-l-4 border-l-sky-primary' : '')}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="font-semibold text-navy-main text-sm">{inq.customer ? inq.customer.full_name : 'Unknown'}</span>

                {inq.urgency && (
                  <span className={'text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ' + (URGENCY_COLORS[inq.urgency] || '')}>
                    {inq.urgency}
                  </span>
                )}
              </div>

              <p className="text-xs text-ink-secondary line-clamp-2">{inq.subject || inq.message}</p>

              <div className="flex flex-wrap items-center gap-2 mt-1.5">
                <span className={'text-[10px] font-semibold px-2 py-0.5 rounded-full capitalize ' + (STATUS_COLORS[inq.status] || 'bg-cloud-100 text-ink-muted')}>
                  {(inq.status || '').replace('_', ' ')}
                </span>

                {inq.is_escalated && (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-violet-100 text-violet-700">Escalated</span>
                )}

                <span className="text-[10px] text-ink-muted capitalize">{inq.source}</span>
                <span className="text-[10px] text-ink-muted">Waiting {timeAgo(inq.last_activity_at || inq.created_at)}</span>
              </div>
            </button>
          ))}

        </div>



        {/* ----- Right side: the inquiry ----- */}
        <div className="flex-1 bg-white border border-cyan-pale rounded-xl shadow-soft flex flex-col overflow-hidden min-h-[420px] max-h-[75vh]">

          {!selected && (
            <div className="flex-1 flex items-center justify-center text-ink-muted text-sm p-6">
              <div className="text-center">
                <MessageSquare className="w-8 h-8 mx-auto mb-2 text-cyan-pale" />
                Select an inquiry to view the details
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
                    </p>

                    {selected.subject && <p className="text-sm font-semibold text-ink-primary mt-1">{selected.subject}</p>}

                    {selected.is_escalated && (
                      <p className="text-xs text-violet-700 mt-1">
                        Escalated by SkyBot{selected.escalation_reason ? ': ' + selected.escalation_reason : ''}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {isUnassigned && !isResolved && (
                      <Button size="sm" onClick={acceptInquiry} loading={busy}>Accept</Button>
                    )}

                    {!isResolved && !isUnassigned && (isMine || isAdmin) && (
                      <Button size="sm" onClick={markResolved} loading={busy}>Mark resolved</Button>
                    )}

                    {isResolved && (isMine || isAdmin) && (
                      <Button size="sm" variant="secondary" onClick={reopen} loading={busy}>Reopen</Button>
                    )}

                    {!isResolved && !isUnassigned && (isMine || isAdmin) && (
                      <Link to="/admin/follow-ups" className="text-xs font-semibold text-sky-primary border border-sky-primary rounded-lg px-3 py-1.5 hover:bg-sky-50">
                        Keep open: go to Follow-Ups
                      </Link>
                    )}
                  </div>

                </div>

                {/* Who is handling it */}
                {!isUnassigned && !isMine && !isAdmin && (
                  <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mt-3">
                    This inquiry was accepted by another staff member. You can read it, but only they can reply.
                  </p>
                )}

                {isMine && !isResolved && (
                  <p className="text-xs text-emerald-700 mt-2">You accepted this inquiry.</p>
                )}

                {isUnassigned && !isResolved && !isAdmin && (
                  <p className="text-xs text-ink-secondary mt-2">Click Accept to take this inquiry and reply.</p>
                )}

                {/* Related booking or package */}
                {(relatedBooking || relatedPackage) && (
                  <div className="text-xs text-ink-secondary bg-cloud-50 border border-cyan-pale rounded-lg px-3 py-2 mt-3 space-y-0.5">
                    {relatedBooking && (
                      <p>
                        <span className="font-semibold">Related booking:</span> {relatedBooking.reference_no || 'Booking'}
                        {relatedBooking.packages ? ' • ' + relatedBooking.packages.title : ''}
                        {relatedBooking.travel_date ? ' • travel ' + formatDate(relatedBooking.travel_date) : ''}
                        {relatedBooking.booking_status ? ' • ' + relatedBooking.booking_status : ''}
                      </p>
                    )}

                    {relatedPackage && (
                      <p><span className="font-semibold">Related package:</span> {relatedPackage.title}{relatedPackage.destination ? ' • ' + relatedPackage.destination : ''}</p>
                    )}
                  </div>
                )}
              </div>



              {/* The conversation */}
              <div className="flex-1 overflow-y-auto p-5 space-y-3">

                <div className="flex justify-start">
                  <div className="max-w-[80%] bg-cloud-50 border border-cyan-pale rounded-2xl rounded-bl-sm px-4 py-3">
                    <p className="text-sm text-navy-main whitespace-pre-line">{selected.message}</p>
                    <p className="text-[10px] text-ink-muted mt-1">
                      {selected.customer ? selected.customer.full_name : 'Customer'} • original inquiry
                    </p>
                  </div>
                </div>

                {messages.map((msg) => {
                  const fromStaff = msg.sender_id !== selected.customer_id;

                  let bubble = 'bg-cloud-50 border border-cyan-pale text-navy-main rounded-bl-sm';
                  let footer = 'text-ink-muted';

                  if (msg.is_internal) {
                    bubble = 'bg-amber-50 border border-amber-200 text-amber-900 rounded-br-sm';
                  } else if (fromStaff) {
                    bubble = 'bg-sky-primary text-white rounded-br-sm';
                    footer = 'text-white/70';
                  }

                  return (
                    <div key={msg.id} className={'flex ' + (fromStaff ? 'justify-end' : 'justify-start')}>
                      <div className={'max-w-[80%] px-4 py-3 rounded-2xl text-sm ' + bubble}>
                        {msg.is_internal && <p className="text-[10px] font-bold uppercase mb-1">Internal note</p>}
                        <p className="whitespace-pre-line">{msg.message}</p>
                        <p className={'text-[10px] mt-1 ' + footer}>{msg.profiles ? msg.profiles.full_name : 'Staff'}</p>
                      </div>
                    </div>
                  );
                })}

              </div>



              {/* Reply box */}
              <div className="p-4 border-t border-cyan-pale space-y-2">

                {notice && (
                  <p role="status" className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">{notice}</p>
                )}

                <textarea
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  rows={3}
                  maxLength={MAX_REPLY_LENGTH}
                  disabled={!canReply || busy}
                  placeholder={canReply ? 'Type a reply for the customer…' : (isResolved ? 'This inquiry is resolved. Reopen it to reply.' : 'Accept the inquiry to reply.')}
                  className="w-full px-4 py-3 rounded-xl bg-cloud-50 border border-cyan-pale text-sm text-navy-main placeholder-ink-muted focus:outline-none focus:ring-2 focus:ring-sky-primary disabled:opacity-60"
                />

                <div className="flex items-center justify-between gap-3">
                  <p className="text-[11px] text-ink-muted">The customer gets a notification.</p>

                  <Button onClick={sendReply} loading={busy} disabled={!canReply || !replyText.trim()}>
                    <Send className="w-4 h-4 mr-1.5 inline" /> Send
                  </Button>
                </div>

              </div>
            </>
          )}

        </div>
      </div>
    </div>
  );
}
