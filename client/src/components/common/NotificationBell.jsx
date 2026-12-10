// =====================================================================
// NotificationBell.jsx
//
// Ang bell icon sa Navbar. Ipinapakita nito ang mga notification ng
// naka-login na user, at kapag may pinindot, dinadala ka nito sa tamang page.
// =====================================================================

import React, { useEffect, useState, useRef } from 'react';

// Para makapunta sa ibang page gamit ang code (hindi Link)
import { useNavigate } from 'react-router-dom';

import { Bell } from 'lucide-react';

import { supabase } from '../../services/supabaseClient';

import { useAuth } from '../../context/AuthContext';



const TYPE_ICONS = {
  booking_status: '📋',
  payment_verified: '✅',
  payment_rejected: '⚠️',
  inquiry_reply: '💬',
  slot_alert: '🔥',
};



export default function NotificationBell() {
  // user = naka-login na account, profile = may role (customer, admin, etc.)
  const { user, profile } = useAuth();

  const navigate = useNavigate();

  // Listahan ng notifications na galing sa database
  const [notifications, setNotifications] = useState([]);

  // true = bukas ang dropdown, false = sarado
  const [open, setOpen] = useState(false);

  // Reference sa buong bell, para malaman kung nag-click sa labas
  const ref = useRef(null);



  // Kunin ang notifications kapag may naka-login na user
  useEffect(() => {
    if (user) fetchNotifications();
  }, [user]);



  // Isara ang dropdown kapag nag-click sa labas ng bell
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);

    // Linisin ang listener kapag nawala ang component
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);



  // Kumuha ng 20 pinakabagong notifications.
  // (Ang database na ang nagsasala: sariling notifications lang ang makikita.)
  const fetchNotifications = async () => {
    const { data } = await supabase
      .from('notifications')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(20);

    setNotifications(data || []);
  };



  // Markahan ang ISANG notification bilang nabasa
  const markAsRead = async (id) => {
    await supabase.from('notifications').update({ is_read: true }).eq('id', id);

    // I-update din ang nasa screen para mawala agad ang blue dot
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
  };



  // Markahan ang LAHAT ng hindi pa nababasa bilang nabasa
  const markAllRead = async () => {
    const unreadIds = notifications.filter((n) => !n.is_read).map((n) => n.id);

    // Kung wala nang hindi pa nababasa, wala nang gagawin
    if (unreadIds.length === 0) return;

    await supabase.from('notifications').update({ is_read: true }).in('id', unreadIds);

    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
  };



  // Kapag may pinindot na notification:
  // 1) markahan na nabasa  2) isara ang listahan  3) pumunta sa tamang page
  const handleClick = async (n) => {
    // Markahan lang kung hindi pa nababasa
    if (!n.is_read) {
      await markAsRead(n.id);
    }

    setOpen(false);

    // Staff ba ito? (kahit anong role na hindi customer)
    const isStaff = profile && profile.role !== 'customer';

    // ----- Para sa STAFF -----
    if (isStaff) {
      // May customer na nag-submit ng payment proof -> Booking Tracking
      if (n.type === 'payment_submitted') {
        navigate('/admin/bookings');
      }

      // Paubos na ang slots -> Manage Packages
      if (n.type === 'slot_alert') {
        navigate('/admin/packages');
      }

      // Walang ibang gagawin para sa staff
      return;
    }

    // ----- Para sa CUSTOMER -----

    // May sagot sa tanong -> Dashboard, tab na Inquiries, at buksan ang thread.
    // Ipinapasa natin ang "state" para malaman ng Dashboard kung ano ang bubuksan.
    // Ang related_id ng notification na ito ay ang id ng inquiry.
    if (n.type === 'inquiry_reply') {
      navigate('/dashboard', { state: { tab: 'inquiries', inquiryId: n.related_id || null } });
      return;
    }

    // Mga notification tungkol sa booking o bayad -> Dashboard, tab na My bookings.
    // Ang related_id ay ang id ng booking, kaya bubuksan din ang booking na iyon.
    const bookingTypes = ['booking_status', 'payment_verified', 'payment_rejected', 'receipt_issued', 'payment_overdue'];

    if (bookingTypes.includes(n.type)) {
      navigate('/dashboard', { state: { tab: 'bookings', bookingId: n.related_id || null } });
    }
  };



  // Kung hindi naka-login, walang bell
  if (!user) return null;

  // Ilan ang hindi pa nababasa (para sa pulang bilang sa bell)
  const unreadCount = notifications.filter((n) => !n.is_read).length;



  return (
    <div className="relative" ref={ref}>

      {/* Ang bell button. Pindutin para buksan o isara ang listahan */}
      <button
        aria-label="Notifications" aria-expanded={open} onClick={() => setOpen((o) => !o)}
        className="relative p-1.5 text-ink-muted hover:text-sky-primary transition-colors"
      >
        <Bell className="w-5 h-5" />

        {/* Pulang bilog na may bilang, lalabas lang kung may hindi pa nababasa */}
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 bg-brand-red text-white text-[10px] font-bold rounded-full w-4 h-4 flex items-center justify-center">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>



      {/* Ang dropdown, lalabas lang kapag open = true */}
      {open && (
        <div className="header-popover absolute right-0 mt-2 w-80 bg-white border border-cyan-pale rounded-xl shadow-softLg overflow-hidden z-50">

          {/* Header: pamagat at "Mark all read" */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-cyan-pale">
            <span className="font-semibold text-navy-main text-sm">Notifications</span>

            {unreadCount > 0 && (
              <button onClick={markAllRead} className="text-xs text-sky-primary hover:underline">
                Mark all read
              </button>
            )}
          </div>



          {/* Listahan (may scroll kung marami) */}
          <div className="max-h-96 overflow-y-auto">
            {notifications.length === 0 ? (
              <p className="text-center text-ink-muted text-sm py-6">No notifications yet.</p>
            ) : (
              notifications.map((n) => (
                <button
                  key={n.id}
                  onClick={() => handleClick(n)}
                  className={`w-full text-left px-4 py-3 border-b border-cyan-pale hover:bg-cloud-50 transition-colors flex gap-3 ${
                    !n.is_read ? 'bg-sky-50/50' : ''
                  }`}
                >
                  {/* Icon ayon sa uri */}
                  <span className="text-lg">{TYPE_ICONS[n.type] || '🔔'}</span>

                  {/* Pamagat, mensahe at oras */}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-navy-main">{n.title}</p>
                    <p className="text-xs text-ink-secondary line-clamp-2">{n.message}</p>
                    <p className="text-[10px] text-ink-muted mt-1">{new Date(n.created_at).toLocaleString()}</p>
                  </div>

                  {/* Blue dot = hindi pa nababasa */}
                  {!n.is_read && <span className="w-2 h-2 rounded-full bg-sky-primary shrink-0 mt-1.5" />}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}