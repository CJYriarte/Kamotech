import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { PROMOTIONS_ENABLED, TOUR_GUIDES_ENABLED } from '../../utils/features';
import { LayoutDashboard, Briefcase, Tag, ClipboardList, MessageSquare, Bell, BarChart3, Users, Contact, Compass, Settings, Menu, ChevronDown } from 'lucide-react';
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
    { label: 'Dashboard', path: '/admin/dashboard', icon: LayoutDashboard },
    { label: 'Manage Packages', path: '/admin/packages', icon: Briefcase },
    { label: 'Promotions', path: '/admin/promotions', icon: Tag, roles: ['csr', 'admin'] },
    { label: 'Booking Tracking', path: '/admin/bookings', icon: ClipboardList },
    { label: 'Inquiries', path: '/admin/inquiries', icon: MessageSquare },
    { label: 'Follow-Ups', path: '/admin/follow-ups', icon: Bell },
    { label: 'Reports', path: '/admin/reports', icon: BarChart3 },
    { label: 'Manage Staff', path: '/admin/staff', icon: Users, roles: ['admin'] },
    { label: 'Customer Accounts', path: '/admin/customers', icon: Contact, roles: ['admin'] },
    { label: 'My Tours', path: '/admin/my-tours', icon: Compass },
    { label: 'My Profile', path: '/admin/profile', icon: Settings },
  ];

  const visibleItems = navItems.filter((item) => {
    if (item.path === '/admin/promotions' && !PROMOTIONS_ENABLED) return false;
    if (item.path === '/admin/my-tours' && !TOUR_GUIDES_ENABLED) return false;
    return !item.roles || item.roles.includes(profile?.role);
  });

  // Stays highlighted on sub-pages too, e.g. /admin/packages/new
  const isItemActive = (path) =>
    location.pathname === path || location.pathname.startsWith(`${path}/`);

  const links = (
    <nav className="staff-links" aria-label="Staff navigation">
      {visibleItems.map(({ label, path, icon: Icon }) => (
        <Link key={path} to={path} aria-current={isItemActive(path) ? 'page' : undefined}>
          <Icon size={18} aria-hidden="true" />{label}
        </Link>
      ))}
    </nav>
  );

  const brand = (
    <div className="staff-brand">
      <img src={logo} alt="SkySurfers Travel and Tours" />
      <span>SkySurfers<small>Staff portal</small></span>
    </div>
  );

  const identity = (
    <p className="staff-identity">
      <strong>{profile?.full_name || '…'}</strong>
      <span>{ROLE_LABELS[profile?.role] || profile?.role}</span>
    </p>
  );

  return (
    <>
      <aside className="staff-rail print:hidden">
        {brand}{links}{identity}
      </aside>
      <header className="staff-mobile print:hidden">
        {brand}
        <details key={location.pathname} onKeyDown={(event) => {
          if (event.key === 'Escape' && event.currentTarget.open) {
            event.currentTarget.open = false;
            event.currentTarget.querySelector('summary').focus();
          }
        }}>
          <summary><Menu size={18} aria-hidden="true" />Menu<ChevronDown size={14} aria-hidden="true" /></summary>
          <div className="staff-menu">{links}{identity}</div>
        </details>
      </header>
    </>
  );
}
