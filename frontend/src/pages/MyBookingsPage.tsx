import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import apiClient from '../api/client';

// --- Types ---

interface BookingEvent {
  id: string;
  name: string;
  venue: string;
  city: string;
  dateTime: string;
  ticketPrice: number | string;
}

interface Booking {
  id: string;
  tickets: number;
  totalPrice: number | string;
  status: 'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'EXPIRED';
  holdExpiresAt: string;
  createdAt: string;
  event: BookingEvent;
}

// --- Status badge config ---

const statusColors: Record<Booking['status'], string> = {
  CONFIRMED: 'bg-green-100 text-green-800',
  PENDING: 'bg-yellow-100 text-yellow-800',
  CANCELLED: 'bg-gray-100 text-gray-600',
  EXPIRED: 'bg-red-100 text-red-800',
};

const statusLabels: Record<Booking['status'], string> = {
  CONFIRMED: 'Confirmed',
  PENDING: 'Pending',
  CANCELLED: 'Cancelled',
  EXPIRED: 'Expired',
};

// --- Countdown helper ---

function formatCountdown(ms: number): string {
  if (ms <= 0) return 'Expired';
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

// --- Countdown hook ---

function useCountdown(targetDate: string | null): string {
  const [remaining, setRemaining] = useState(() => {
    if (!targetDate) return 0;
    return Math.max(0, new Date(targetDate).getTime() - Date.now());
  });

  useEffect(() => {
    if (!targetDate) return;
    const tick = () => {
      setRemaining(Math.max(0, new Date(targetDate).getTime() - Date.now()));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [targetDate]);

  return formatCountdown(remaining);
}

// --- BookingCard component ---

interface BookingCardProps {
  booking: Booking;
  onCancel: (id: string) => void;
  onPayNow: (id: string) => void;
  cancelling: string | null;
}

function BookingCard({ booking, onCancel, onPayNow, cancelling }: BookingCardProps) {
  const countdown = useCountdown(
    booking.status === 'PENDING' ? booking.holdExpiresAt : null,
  );
  const eventDate = new Date(booking.event.dateTime);
  const isPastEvent = eventDate < new Date();

  const formattedDate = eventDate.toLocaleDateString('en-US', {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  const formattedTime = eventDate.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const showCancelOnConfirmed =
    booking.status === 'CONFIRMED' && !isPastEvent;
  const showPendingActions = booking.status === 'PENDING';
  const isCancelling = cancelling === booking.id;

  return (
    <div className="bg-white rounded-xl shadow-md overflow-hidden hover:shadow-lg transition-shadow">
      <div className="p-5">
        {/* Status badge */}
        <span
          className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold ${statusColors[booking.status]}`}
          data-testid={`status-badge-${booking.id}`}
        >
          {statusLabels[booking.status]}
        </span>

        {/* Event name */}
        <h3 className="mt-2 text-lg font-bold text-gray-900 truncate">
          {booking.event.name}
        </h3>

        {/* Venue and city */}
        <p className="mt-1 text-sm text-gray-600">
          {booking.event.venue} &middot; {booking.event.city}
        </p>

        {/* Date and time */}
        <p className="mt-1 text-sm text-gray-500">
          {formattedDate} at {formattedTime}
        </p>

        {/* Tickets and price */}
        <div className="mt-3 flex items-center justify-between">
          <span className="text-sm text-gray-700">
            {booking.tickets} {booking.tickets === 1 ? 'ticket' : 'tickets'}
          </span>
          <span className="text-lg font-semibold text-gray-900">
            ₹{Number(booking.totalPrice).toFixed(2)}
          </span>
        </div>

        {/* Pending: countdown + Pay Now + Cancel */}
        {showPendingActions && (
          <div className="mt-4 space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-yellow-700 font-medium">Hold expires in</span>
              <span className="font-mono text-yellow-800 font-semibold" data-testid={`countdown-${booking.id}`}>
                {countdown}
              </span>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => onCancel(booking.id)}
                disabled={isCancelling}
                className="flex-1 rounded-lg bg-gray-200 px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-300 transition disabled:opacity-50"
              >
                {isCancelling ? 'Cancelling…' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => onPayNow(booking.id)}
                className="flex-1 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:ring-offset-2 transition"
              >
                Pay Now
              </button>
            </div>
          </div>
        )}

        {/* Confirmed + future event: Cancel button */}
        {showCancelOnConfirmed && (
          <div className="mt-4">
            <button
              type="button"
              onClick={() => onCancel(booking.id)}
              disabled={isCancelling}
              className="w-full rounded-lg bg-red-50 border border-red-200 px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-100 transition disabled:opacity-50"
            >
              {isCancelling ? 'Cancelling…' : 'Cancel Booking'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// --- Main page ---

export default function MyBookingsPage() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);

  const fetchBookings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.get<Booking[]>('/api/bookings/me');
      setBookings(res.data);
    } catch {
      setError('Failed to load bookings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBookings();
  }, [fetchBookings]);

  function handleCancelClick(bookingId: string) {
    setConfirmCancelId(bookingId);
  }

  async function confirmCancel() {
    if (!confirmCancelId) return;
    setCancelling(confirmCancelId);
    setConfirmCancelId(null);
    try {
      await apiClient.post(`/api/bookings/${confirmCancelId}/cancel`);
      await fetchBookings();
    } catch {
      setError('Failed to cancel booking.');
    } finally {
      setCancelling(null);
    }
  }

  function dismissConfirmDialog() {
    setConfirmCancelId(null);
  }

  async function handlePayNow(bookingId: string) {
    try {
      const res = await apiClient.post<{ bookingId: string; paymentUrl: string }>(
        `/api/bookings/${bookingId}/pay`,
      );
      window.location.href = res.data.paymentUrl;
    } catch {
      // If the pay endpoint doesn't exist yet, try re-booking flow
      setError('Failed to initiate payment. Please try again.');
    }
  }

  return (
    <>
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <h1 className="text-2xl font-bold text-gray-900 mb-6">My Bookings</h1>

        {/* Error */}
        {error && (
          <div
            role="alert"
            className="mb-6 rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {/* Loading */}
        {loading && (
          <div className="text-center py-12">
            <p className="text-gray-500">Loading bookings…</p>
          </div>
        )}

        {/* Empty state */}
        {!loading && !error && bookings.length === 0 && (
          <div className="text-center py-16">
            <svg
              className="mx-auto h-12 w-12 text-gray-400"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
              />
            </svg>
            <h2 className="mt-4 text-lg font-semibold text-gray-900">
              No bookings yet
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              Browse events and book your first ticket.
            </p>
            <Link
              to="/dashboard"
              className="mt-4 inline-block rounded-lg bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:ring-offset-2 transition"
            >
              Browse Events
            </Link>
          </div>
        )}

        {/* Bookings grid */}
        {!loading && bookings.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {bookings.map((booking) => (
              <BookingCard
                key={booking.id}
                booking={booking}
                onCancel={handleCancelClick}
                onPayNow={handlePayNow}
                cancelling={cancelling}
              />
            ))}
          </div>
        )}
      </main>

      {/* Confirmation dialog */}
      {confirmCancelId && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm cancellation"
        >
          <div className="bg-white rounded-xl shadow-xl p-6 max-w-sm w-full mx-4">
            <h3 className="text-lg font-bold text-gray-900 mb-2">
              Cancel Booking?
            </h3>
            <p className="text-sm text-gray-600 mb-6">
              Are you sure you want to cancel this booking? This action cannot be
              undone.
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={dismissConfirmDialog}
                className="flex-1 rounded-lg bg-gray-200 px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-300 transition"
              >
                Keep Booking
              </button>
              <button
                type="button"
                onClick={confirmCancel}
                className="flex-1 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-500 focus:outline-none focus:ring-2 focus:ring-red-400 focus:ring-offset-2 transition"
              >
                Yes, Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
