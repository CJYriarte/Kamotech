import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { PROMOTIONS_ENABLED, TOUR_GUIDES_ENABLED } from '../../utils/features';
import logo from '../../assets/branding/logo.png';



const ROLE_LABELS = {
  customer: 'Customer',
  csr: 'CSR',
  admin: 'Admin',
};



export default function AdminSidebar() {
  const location = useLocation();
  const { profile } = useAuth();

  // "roles" is optional. If it is missing, every staff role sees the link.
  const navItems = [
    { label: 'Dashboard', path: '/admin/dashboard', icon: '📊' },
    { label: 'Manage Packages', path: '/admin/packages', icon: '🧳' },
    { label: 'Promotions', path: '/admin/promotions', icon: '🏷️', roles: ['csr', 'admin'] },
    { label: 'Booking Tracking', path: '/admin/bookings', icon: '📋' },
    { label: 'Inquiries (Gemini)', path: '/admin/inquiries', icon: '💬' },
    { label: 'Follow-Ups', path: '/admin/follow-ups', icon: '📌' },
    { label: 'Reports', path: '/admin/reports', icon: '📈' },
    { label: 'Manage Staff', path: '/admin/staff', icon: '👥', roles: ['admin'] },
    { label: 'Customer Accounts', path: '/admin/customers', icon: '🙋', roles: ['admin'] },
    { label: 'My Tours', path: '/admin/my-tours', icon: '🧭' },
    { label: 'My Profile', path: '/admin/profile', icon: '⚙️' },
  ];

  const visibleItems = navItems.filter((item) => {
    if (item.path === '/admin/promotions' && !PROMOTIONS_ENABLED) return false;
    if (item.path === '/admin/my-tours' && !TOUR_GUIDES_ENABLED) return false;
    return !item.roles || item.roles.includes(profile?.role);
  });

  // Stays highlighted on sub-pages too, e.g. /admin/packages/new
  const isItemActive = (path) =>
    location.pathname === path || location.pathname.startsWith(`${path}/`);

  return (
    <aside className="w-64 bg-navy-main text-white min-h-screen p-4 flex flex-col justify-between print:hidden">

      <div>
        <div className="flex items-center gap-2 mb-8 px-2">
          <img src={logo} alt="SkySurfers" className="h-9 w-auto" />
          <span className="font-bold text-sm tracking-wide">Portal</span>
        </div>

        <nav className="space-y-1">
          {visibleItems.map((item) => (
            <Link
              key={item.path}
              to={item.path}
              className={`flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors ${
                isItemActive(item.path)
                  ? 'bg-sky-primary text-white'
                  : 'text-cyan-pale hover:bg-navy-deep hover:text-white'
              }`}
            >
              <span>{item.icon}</span>
              <span>{item.label}</span>
            </Link>
          ))}
        </nav>
      </div>

      <div className="border-t border-navy-deep pt-4 px-2 text-xs text-cyan-light">
        Logged in as:{' '}
        <span className="text-white font-semibold">
          {profile ? `${profile.full_name} (${ROLE_LABELS[profile.role] || profile.role})` : '…'}
        </span>
      </div>

    </aside>
  );
}
