import { useEffect, useState } from 'react';
import apiClient from '../../api/client';

interface DashboardStats {
  totalUsers: number;
  activeEvents: number;
  ticketsSold: number;
  totalRevenue: number;
  recentBookings: Array<{
    id: string;
    tickets: number;
    totalPrice: string;
    status: string;
    createdAt: string;
    user: { name: string; email: string };
    event: { name: string; eventCode: string };
  }>;
}

export default function AdminDashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiClient
      .get('/api/admin/stats')
      .then((res) => setStats(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="text-center py-12 text-gray-500">Loading dashboard...</div>;
  }

  if (!stats) {
    return <div className="text-center py-12 text-red-500">Failed to load stats</div>;
  }

  const kpiCards = [
    { label: 'Total Revenue', value: `$${stats.totalRevenue.toLocaleString()}`, color: 'bg-green-500', icon: '💰' },
    { label: 'Tickets Sold', value: stats.ticketsSold.toLocaleString(), color: 'bg-blue-500', icon: '🎫' },
    { label: 'Active Events', value: stats.activeEvents.toLocaleString(), color: 'bg-purple-500', icon: '🎭' },
    { label: 'Total Users', value: stats.totalUsers.toLocaleString(), color: 'bg-orange-500', icon: '👥' },
  ];

  const statusColor: Record<string, string> = {
    CONFIRMED: 'bg-green-100 text-green-800',
    PENDING: 'bg-yellow-100 text-yellow-800',
    CANCELLED: 'bg-gray-100 text-gray-800',
    EXPIRED: 'bg-red-100 text-red-800',
  };

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Dashboard</h1>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {kpiCards.map((kpi) => (
          <div key={kpi.label} className="bg-white rounded-xl shadow-sm p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-500">{kpi.label}</p>
                <p className="text-2xl font-bold text-gray-900 mt-1">{kpi.value}</p>
              </div>
              <div className={`${kpi.color} text-white w-12 h-12 rounded-lg flex items-center justify-center text-xl`}>
                {kpi.icon}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Recent Bookings */}
      <div className="bg-white rounded-xl shadow-sm">
        <div className="px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">Recent Bookings</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Booking ID</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">User</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Event</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Tickets</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Amount</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {stats.recentBookings.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-8 text-center text-gray-400">
                    No bookings yet
                  </td>
                </tr>
              ) : (
                stats.recentBookings.map((booking) => (
                  <tr key={booking.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 text-sm font-mono text-gray-600">
                      {booking.id.slice(0, 8)}...
                    </td>
                    <td className="px-6 py-4">
                      <p className="text-sm font-medium text-gray-900">{booking.user.name}</p>
                      <p className="text-xs text-gray-500">{booking.user.email}</p>
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-900">{booking.event.name}</td>
                    <td className="px-6 py-4 text-sm text-gray-900">{booking.tickets}</td>
                    <td className="px-6 py-4 text-sm font-medium text-gray-900">
                      ${Number(booking.totalPrice).toFixed(2)}
                    </td>
                    <td className="px-6 py-4">
                      <span className={`px-2 py-1 text-xs font-medium rounded-full ${statusColor[booking.status] || ''}`}>
                        {booking.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-500">
                      {new Date(booking.createdAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
