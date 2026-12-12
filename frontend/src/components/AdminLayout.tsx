import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

const navItems = [
  { to: '/admin', label: 'Dashboard', icon: '📊', end: true },
  { to: '/admin/events', label: 'Manage Events', icon: '🎭', end: false },
  { to: '/admin/bookings', label: 'Bookings', icon: '🎫', end: false },
  { to: '/admin/users', label: 'Users', icon: '👥', end: false },
];

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-gray-100">
      {/* Mobile header */}
      <div className="lg:hidden bg-gray-900 text-white px-4 py-3 flex items-center justify-between">
        <button onClick={() => setSidebarOpen(!sidebarOpen)} className="text-2xl">
          ☰
        </button>
        <span className="font-bold text-lg">Admin Panel</span>
        <button onClick={handleLogout} className="text-sm bg-red-600 px-3 py-1 rounded">
          Logout
        </button>
      </div>

      <div className="flex">
        {/* Sidebar */}
        <aside
          className={`${
            sidebarOpen ? 'block' : 'hidden'
          } lg:block w-64 bg-gray-900 text-white min-h-screen fixed lg:sticky top-0 z-30`}
        >
          <div className="p-6 border-b border-gray-700">
            <h1 className="text-xl font-bold">🎟️ EventBook</h1>
            <p className="text-sm text-gray-400 mt-1">Admin Panel</p>
          </div>

          <nav className="mt-4">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-6 py-3 text-sm transition-colors ${
                    isActive
                      ? 'bg-indigo-600 text-white border-r-4 border-indigo-400'
                      : 'text-gray-300 hover:bg-gray-800 hover:text-white'
                  }`
                }
              >
                <span className="text-lg">{item.icon}</span>
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="absolute bottom-0 w-full p-4 border-t border-gray-700">
            <div className="text-sm text-gray-400 mb-2">
              <p className="font-medium text-white">{user?.name || 'Admin'}</p>
              <p className="text-xs">{user?.email}</p>
            </div>
            <button
              onClick={handleLogout}
              className="w-full text-left text-sm text-red-400 hover:text-red-300"
            >
              ← Sign out
            </button>
          </div>
        </aside>

        {/* Overlay for mobile */}
        {sidebarOpen && (
          <div
            className="fixed inset-0 bg-black/50 z-20 lg:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        {/* Main content */}
        <main className="flex-1 p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
