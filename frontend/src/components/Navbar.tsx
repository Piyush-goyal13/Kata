import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

export default function Navbar() {
  const { user, isAdmin, logout } = useAuth();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  function isActive(path: string) {
    return location.pathname === path;
  }

  const linkBase =
    'rounded-md px-3 py-2 text-sm font-medium transition-colors';
  const activeCls = 'bg-indigo-700 text-white';
  const inactiveCls = 'text-indigo-100 hover:bg-indigo-500 hover:text-white';

  return (
    <nav className="bg-indigo-600 shadow-md">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-14 items-center justify-between">
          {/* Logo / App name */}
          <Link
            to="/dashboard"
            className="flex items-center gap-2 text-white font-bold text-lg tracking-tight"
          >
            <svg
              className="h-6 w-6"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth="2"
              stroke="currentColor"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15.75 10.5V6a3.75 3.75 0 10-7.5 0v4.5m11.356-1.993l1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 01-1.12-1.243l1.264-12A1.125 1.125 0 015.513 7.5h12.974c.576 0 1.059.435 1.119 1.007z"
              />
            </svg>
            EventBook
          </Link>

          {/* Desktop nav links */}
          <div className="hidden sm:flex sm:items-center sm:gap-2">
            <Link
              to="/dashboard"
              className={`${linkBase} ${isActive('/dashboard') ? activeCls : inactiveCls}`}
            >
              Dashboard
            </Link>
            <Link
              to="/my-bookings"
              className={`${linkBase} ${isActive('/my-bookings') ? activeCls : inactiveCls}`}
            >
              My Bookings
            </Link>
            {isAdmin && (
              <Link
                to="/admin"
                className={`${linkBase} ${isActive('/admin') ? activeCls : inactiveCls}`}
              >
                Admin
              </Link>
            )}
          </div>

          {/* Desktop user info + logout */}
          <div className="hidden sm:flex sm:items-center sm:gap-3">
            <span className="text-sm text-indigo-100 truncate max-w-[180px]">
              {user?.email}
            </span>
            <button
              type="button"
              onClick={logout}
              className="rounded-md bg-indigo-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-800 transition-colors"
            >
              Sign out
            </button>
          </div>

          {/* Mobile hamburger */}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="sm:hidden inline-flex items-center justify-center rounded-md p-2 text-indigo-100 hover:bg-indigo-500 hover:text-white transition-colors"
            aria-expanded={mobileOpen}
            aria-label="Toggle navigation menu"
          >
            {mobileOpen ? (
              <svg
                className="h-6 w-6"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth="2"
                stroke="currentColor"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            ) : (
              <svg
                className="h-6 w-6"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth="2"
                stroke="currentColor"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5"
                />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      {mobileOpen && (
        <div className="sm:hidden border-t border-indigo-500">
          <div className="space-y-1 px-4 py-3">
            <Link
              to="/dashboard"
              onClick={() => setMobileOpen(false)}
              className={`block ${linkBase} ${isActive('/dashboard') ? activeCls : inactiveCls}`}
            >
              Dashboard
            </Link>
            <Link
              to="/my-bookings"
              onClick={() => setMobileOpen(false)}
              className={`block ${linkBase} ${isActive('/my-bookings') ? activeCls : inactiveCls}`}
            >
              My Bookings
            </Link>
            {isAdmin && (
              <Link
                to="/admin"
                onClick={() => setMobileOpen(false)}
                className={`block ${linkBase} ${isActive('/admin') ? activeCls : inactiveCls}`}
              >
                Admin
              </Link>
            )}
          </div>
          <div className="border-t border-indigo-500 px-4 py-3">
            <p className="text-sm text-indigo-100 truncate">{user?.email}</p>
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                logout();
              }}
              className="mt-2 w-full rounded-md bg-indigo-700 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-800 transition-colors text-left"
            >
              Sign out
            </button>
          </div>
        </div>
      )}
    </nav>
  );
}
