import { Mail, Menu, Phone, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { BrandLogo } from './BrandLogo';

export function Layout({ children }: { children: ReactNode }) {
  const { user, isStaff, isAdmin, toasts, dismissToast } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `text-sm font-medium whitespace-nowrap shrink-0 transition-colors pb-0.5 ${
      isActive
        ? 'text-[#3A2B24] border-b-2 border-[#C6A15B]'
        : 'text-[#6E6156] hover:text-[#3A2B24] border-b-2 border-transparent'
    }`;

  const scrollToContact = () => {
    setMobileOpen(false);
    const el = document.getElementById('contact');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
    else navigate('/#contact');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F3] text-[#3A2B24]">
      {/* Refined Hospitality Top Navigation Bar */}
      <header className="sticky top-0 z-40 h-16 bg-white/95 backdrop-blur-md border-b border-[#E6DECE]">
        <div className="max-w-[1280px] mx-auto h-full px-6 flex items-center justify-between gap-6">
          {/* Zone 1: InnReservaa Royal Crest & Wordmark */}
          <Link
            to="/"
            className="inline-flex items-center gap-2.5 font-serif-display text-2xl font-semibold tracking-tight text-[#3A2B24] whitespace-nowrap shrink-0"
          >
            <BrandLogo variant="light" size="md" />
            <span>InnReservaa</span>
          </Link>

          {/* Zone 2: Primary Navigation Links */}
          <nav className="hidden lg:flex items-center gap-6" aria-label="Primary navigation">
            <NavLink to="/" end className={linkClass}>
              Home
            </NavLink>
            <NavLink to="/hotels" className={linkClass}>
              Explore Hotels
            </NavLink>
            <NavLink to="/bookings" className={linkClass}>
              My Bookings
            </NavLink>
            <NavLink to="/loyalty" className={linkClass}>
              Loyalty Rewards
            </NavLink>
            <button
              type="button"
              onClick={scrollToContact}
              className="text-sm font-medium whitespace-nowrap shrink-0 transition-colors pb-0.5 text-[#6E6156] hover:text-[#3A2B24] border-b-2 border-transparent cursor-pointer"
            >
              Contact
            </button>
            {isStaff && (
              <NavLink to="/staff" className={linkClass}>
                Staff Desk
              </NavLink>
            )}
            {isAdmin && (
              <NavLink to="/admin" className={linkClass}>
                Admin
              </NavLink>
            )}
          </nav>

          {/* Zone 3: Auth Actions */}
          <div className="flex items-center gap-2.5 shrink-0">
            {user ? (
              <button
                type="button"
                onClick={() => navigate('/profile')}
                className="px-4 py-2 rounded-lg bg-[#3A2B24] text-white text-sm font-medium hover:bg-[#4E3B31] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {user.name.split(' ')[0]}
              </button>
            ) : (
              <>
                <Link
                  to="/login"
                  className="hidden sm:inline-flex px-3.5 py-2 rounded-lg border border-[#3A2B24]/25 text-[#3A2B24] text-sm font-medium hover:bg-[#F1EBDD] transition-colors whitespace-nowrap shrink-0"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  className="px-4 py-2 rounded-lg bg-[#3A2B24] text-white text-sm font-medium hover:bg-[#4E3B31] transition-colors whitespace-nowrap shrink-0"
                >
                  Register
                </Link>
              </>
            )}
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              className="lg:hidden p-2 rounded-lg text-[#3A2B24] hover:bg-[#F1EBDD] cursor-pointer"
              aria-label="Toggle menu"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile navigation drawer */}
        {mobileOpen && (
          <div className="lg:hidden bg-white border-b border-[#E6DECE] px-6 py-4 flex flex-col gap-3 shadow-sm">
            <Link to="/" onClick={() => setMobileOpen(false)} className="text-sm font-medium text-[#3A2B24] py-1">
              Home
            </Link>
            <Link to="/hotels" onClick={() => setMobileOpen(false)} className="text-sm font-medium text-[#3A2B24] py-1">
              Explore Hotels
            </Link>
            <Link to="/bookings" onClick={() => setMobileOpen(false)} className="text-sm font-medium text-[#3A2B24] py-1">
              My Bookings
            </Link>
            <Link to="/loyalty" onClick={() => setMobileOpen(false)} className="text-sm font-medium text-[#3A2B24] py-1">
              Loyalty Rewards
            </Link>
            <button
              type="button"
              onClick={scrollToContact}
              className="text-left text-sm font-medium text-[#3A2B24] py-1 cursor-pointer"
            >
              Contact
            </button>
            {isStaff && (
              <Link to="/staff" onClick={() => setMobileOpen(false)} className="text-sm font-medium text-[#3A2B24] py-1">
                Staff Desk
              </Link>
            )}
            {isAdmin && (
              <Link to="/admin" onClick={() => setMobileOpen(false)} className="text-sm font-medium text-[#3A2B24] py-1">
                Admin Dashboard
              </Link>
            )}
            {!user ? (
              <div className="pt-2 border-t border-[#E6DECE] flex gap-2">
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 text-center px-3 py-2 rounded-lg border border-[#3A2B24]/25 text-sm font-medium text-[#3A2B24]"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 text-center px-3 py-2 rounded-lg bg-[#3A2B24] text-sm font-medium text-white"
                >
                  Register
                </Link>
              </div>
            ) : (
              <Link to="/profile" onClick={() => setMobileOpen(false)} className="text-sm font-medium text-[#8F6D2B] py-1">
                My Profile ({user.name.split(' ')[0]})
              </Link>
            )}
          </div>
        )}
      </header>

      {/* Main viewport */}
      <main className="flex-1">{children}</main>

      {/* Refined Espresso Footer & Contact Section */}
      <footer id="contact" className="bg-[#3A2B24] text-white/85 mt-16">
        <div className="max-w-[1280px] mx-auto px-6 py-14 grid grid-cols-1 md:grid-cols-12 gap-10">
          <div className="md:col-span-5">
            <div className="inline-flex items-center gap-2.5 font-serif-display text-2xl font-semibold text-white">
              <BrandLogo variant="dark" size="md" />
              <span>InnReservaa</span>
            </div>
            <p className="mt-3 text-sm text-white/70 max-w-md leading-relaxed">
              Book Direct. Stay Better. Get Rewarded. Direct reservations, member-exclusive pricing, tier-based loyalty rewards, and attentive guest care across India.
            </p>
            <div className="mt-5 space-y-2 text-xs text-white/75">
              <div className="flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 text-[#C6A15B] shrink-0" />
                <span>reservations@innreservaa.com (demo contact)</span>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="w-3.5 h-3.5 text-[#C6A15B] shrink-0" />
                <span>+91 44 4000 1800 · 24/7 Direct Guest Desk</span>
              </div>
            </div>
          </div>

          <div className="md:col-span-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#C6A15B] mb-3">Explore</div>
            <div className="flex flex-col gap-2 text-sm">
              <Link to="/" className="text-white/75 hover:text-white transition-colors">
                Home
              </Link>
              <Link to="/hotels" className="text-white/75 hover:text-white transition-colors">
                Explore Hotels
              </Link>
              <Link to="/loyalty" className="text-white/75 hover:text-white transition-colors">
                Loyalty Rewards
              </Link>
              <Link to="/bookings" className="text-white/75 hover:text-white transition-colors">
                My Bookings
              </Link>
            </div>
          </div>

          <div className="md:col-span-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#C6A15B] mb-3">Account</div>
            <div className="flex flex-col gap-2 text-sm">
              <Link to="/login" className="text-white/75 hover:text-white transition-colors">
                Login
              </Link>
              <Link to="/register" className="text-white/75 hover:text-white transition-colors">
                Register
              </Link>
              <Link to="/forgot-password" className="text-white/75 hover:text-white transition-colors">
                Forgot Password
              </Link>
              <Link to="/reset-password" className="text-white/75 hover:text-white transition-colors">
                Reset Password
              </Link>
            </div>
          </div>

          <div className="md:col-span-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#C6A15B] mb-3">Operations</div>
            <div className="flex flex-col gap-2 text-sm">
              <Link to="/staff" className="text-white/75 hover:text-white transition-colors">
                Front Office & Guest Care
              </Link>
              <Link to="/admin" className="text-white/75 hover:text-white transition-colors">
                Admin & Revenue Analytics
              </Link>
              <p className="text-xs text-white/55 pt-2 leading-relaxed">
                Demo listings and illustrative guest reviews are clearly identified for project review.
              </p>
            </div>
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="max-w-[1280px] mx-auto px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-white/60">
            <span>© {new Date().getFullYear()} InnReservaa Hotels & Resorts</span>
            <span>Direct Booking Guarantee · Flexible Policies · Transparent Rewards</span>
          </div>
        </div>
      </footer>

      {/* Toast Notification Host */}
      {toasts.length > 0 && (
        <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`pointer-events-auto flex items-start justify-between gap-3 rounded-lg px-4 py-3 text-sm shadow-lg border transition-all ${
                t.type === 'success'
                  ? 'bg-[#3A2B24] text-white border-[#747B55]'
                  : t.type === 'error'
                  ? 'bg-[#7F1D1D] text-white border-[#DC2626]'
                  : 'bg-white text-[#3A2B24] border-[#E6DECE]'
              }`}
            >
              <span>{t.text}</span>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                className="opacity-70 hover:opacity-100 shrink-0 cursor-pointer"
                aria-label="Dismiss notification"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
