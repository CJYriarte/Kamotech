import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Sparkles, User, LogOut, Settings, Search } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import logo from '../../assets/branding/logo.png';
import NotificationBell from './NotificationBell';
import CurrencySwitcher from './CurrencySwitcher';



const SUB_LINKS = [
  { label: 'All packages', to: '/packages' },
  { label: 'Domestic', to: '/packages?category=domestic' },
  { label: 'International', to: '/packages?category=international' },
  { label: 'Cruises', to: '/packages?category=cruise' },
  { label: 'Educational', to: '/packages?category=educational' },
];



export default function Navbar() {
  const { user, profile, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [query, setQuery] = useState('');
  const [scrolled, setScrolled] = useState(false);

  const isHome = location.pathname === '/' || location.pathname === '/packages';



  // On the home page the big hero search is visible first; the header search appears after scrolling (like Klook)
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 300);

    onScroll();
    window.addEventListener('scroll', onScroll);

    return () => window.removeEventListener('scroll', onScroll);
  }, []);



  useEffect(() => {
    const q = new URLSearchParams(location.search).get('q') || '';
    setQuery(isHome ? q : '');
  }, [location.pathname, location.search]);



  const showSearch = !isHome || scrolled;



  const handleSearch = (e) => {
    e.preventDefault();

    const q = query.trim();
    navigate(q ? `/packages?q=${encodeURIComponent(q)}` : '/packages');
  };



  return (
    <header className="bg-white sticky top-0 z-40">

      {/* Row 1 */}
      <div className="border-b border-cloud-200">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between gap-4">

          <div className="flex items-center gap-4 min-w-0">

            <Link to="/" className="shrink-0">
              <img src={logo} alt="SkySurfers Travel and Tours" className="h-9 w-auto" />
            </Link>

            {showSearch && (
              <form onSubmit={handleSearch} className="hidden sm:flex items-center bg-cloud-100 rounded-full pl-4 pr-2 w-56 md:w-72">
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search destinations or packages"
                  className="bg-transparent flex-1 min-w-0 py-2 text-xs text-navy-main placeholder-ink-muted focus:outline-none"
                />
                <button type="submit" className="p-1.5 text-ink-primary" aria-label="Search">
                  <Search className="w-4 h-4" />
                </button>
              </form>
            )}

          </div>



          <div className="flex items-center gap-4 text-xs font-medium text-ink-primary shrink-0">

            <CurrencySwitcher />

            {user ? (
              <div className="flex items-center gap-3">

                <NotificationBell />

                <Link to="/profile" className="p-1.5 text-ink-muted hover:text-sky-primary transition-colors" title="Profile Settings">
                  <Settings className="w-5 h-5" />
                </Link>

                <Link
                  to={profile?.role === 'customer' ? '/dashboard' : '/admin/dashboard'}
                  className="flex items-center gap-2 text-xs bg-cloud-100 hover:bg-cloud-200 px-3 py-1.5 rounded-full text-navy-main transition-all"
                >
                  <User className="w-4 h-4 text-sky-primary" />
                  <span className="max-w-[8rem] truncate">{profile?.full_name || 'Account'}</span>
                </Link>

                <button onClick={signOut} className="p-1.5 text-ink-muted hover:text-brand-red transition-colors" title="Sign Out">
                  <LogOut className="w-5 h-5" />
                </button>

              </div>
            ) : (
              <>
                <button onClick={() => navigate('/login')} className="hover:text-sky-primary transition-colors">
                  Sign up
                </button>

                <button
                  onClick={() => navigate('/login')}
                  className="px-4 py-1.5 rounded-full bg-sky-primary hover:bg-sky-deep text-white font-semibold transition-colors"
                >
                  Log in
                </button>
              </>
            )}

          </div>

        </div>
      </div>



      {/* Row 2 */}
      <div className="border-b border-cloud-200">
        <div className="max-w-5xl mx-auto px-4 h-10 flex items-center gap-6 overflow-x-auto whitespace-nowrap text-xs font-medium text-ink-primary">

          {SUB_LINKS.map((link) => (
            <Link key={link.to} to={link.to} className="hover:text-sky-primary transition-colors">
              {link.label}
            </Link>
          ))}

          <span className="h-4 w-px bg-cloud-200" />

          <Link to="/trip-matcher" className="flex items-center gap-1.5 text-amber-600 hover:text-amber-700 font-semibold transition-colors">
            <Sparkles className="w-4 h-4" />
            Find My Trip
          </Link>

        </div>
      </div>

    </header>
  );
}