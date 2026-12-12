import { useState } from 'react';
import type { FormEvent } from 'react';
import apiClient from '../api/client';
import type { EventData } from './EventCard';

interface BookingModalProps {
  event: EventData;
  isOpen: boolean;
  onClose: () => void;
}

interface BookingResponse {
  bookingId: string;
  paymentUrl: string;
}

export default function BookingModal({
  event,
  isOpen,
  onClose,
}: BookingModalProps) {
  const [tickets, setTickets] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const price = Number(event.ticketPrice);
  const totalPrice = price * tickets;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await apiClient.post<BookingResponse>(
        `/api/events/${event.id}/book`,
        { tickets },
      );
      window.location.href = res.data.paymentUrl;
    } catch (err: unknown) {
      const axiosErr = err as {
        response?: { data?: { error?: string } };
      };
      setError(
        axiosErr.response?.data?.error ||
          'Booking failed. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }

  function handleOverlayClick() {
    if (!loading) {
      onClose();
    }
  }

  return (
    <div
      className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
      onClick={handleOverlayClick}
      role="dialog"
      aria-modal="true"
      aria-label="Book tickets"
    >
      <div
        className="bg-white rounded-xl shadow-xl p-6 max-w-md w-full mx-4"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-lg font-bold text-gray-900 mb-1">
          Book Tickets
        </h3>
        <p className="text-sm text-gray-600 mb-4">{event.name}</p>

        <div className="mb-4 flex items-center justify-between text-sm text-gray-700">
          <span>Price per ticket</span>
          <span className="font-semibold">${price.toFixed(2)}</span>
        </div>

        <div className="mb-4 flex items-center justify-between text-sm text-gray-700">
          <span>Seats available</span>
          <span className="font-semibold">{event.seatsAvailable}</span>
        </div>

        <form onSubmit={handleSubmit}>
          <label
            htmlFor="ticket-count"
            className="block text-sm font-medium text-gray-700 mb-1"
          >
            Number of tickets
          </label>
          <input
            id="ticket-count"
            type="number"
            min={1}
            max={event.seatsAvailable}
            value={tickets}
            onChange={(e) => setTickets(Math.max(1, Number(e.target.value)))}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none transition mb-4"
            disabled={loading}
          />

          <div className="mb-4 flex items-center justify-between text-base font-semibold text-gray-900">
            <span>Total</span>
            <span>${totalPrice.toFixed(2)}</span>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="flex-1 rounded-lg bg-gray-200 px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-300 transition disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:ring-offset-2 transition disabled:opacity-50"
            >
              {loading ? 'Booking…' : 'Confirm Booking'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
