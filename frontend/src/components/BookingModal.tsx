import { useState } from 'react';
import apiClient from '../api/client';
import type { EventData, SeatTier } from './EventCard';

interface BookingResponse {
  booking: { id: string };
  simulated?: boolean;
  redirectUrl?: string;
  orderId?: string;
  amount?: number;
  currency?: string;
  keyId?: string;
  bookingId?: string;
}

interface BookingModalProps {
  event: EventData;
  isOpen: boolean;
  onClose: () => void;
}

const tierOrder = { DIAMOND: 0, GOLD: 1, SILVER: 2 };
const tierEmoji: Record<string, string> = {
  DIAMOND: '💎',
  GOLD: '🥇',
  SILVER: '🥈',
};

export default function BookingModal({ event, isOpen, onClose }: BookingModalProps) {
  const availableTiers = event.tiers
    .filter((t) => t.availableSeats > 0)
    .sort((a, b) => (tierOrder[a.name] ?? 9) - (tierOrder[b.name] ?? 9));

  const [selectedTier, setSelectedTier] = useState<SeatTier | null>(
    availableTiers[0] || null,
  );
  const [tickets, setTickets] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const price = selectedTier ? Number(selectedTier.price) : 0;
  const totalPrice = price * tickets;
  const maxTickets = selectedTier ? selectedTier.availableSeats : 1;

  const handleTierChange = (tier: SeatTier) => {
    setSelectedTier(tier);
    setTickets(1);
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTier) return;

    setLoading(true);
    setError('');

    try {
      const res = await apiClient.post<BookingResponse>(
        `/api/events/${event.id}/book`,
        { tierId: selectedTier.id, tickets },
      );

      const data = res.data;

      if (data.simulated || data.redirectUrl) {
        // Simulated payment — redirect to success
        window.location.href = data.redirectUrl || '/payment/success';
        return;
      }

      // Open Razorpay checkout popup
      const options = {
        key: data.keyId,
        amount: data.amount,
        currency: data.currency,
        name: 'EventBook',
        description: `${event.name} — ${selectedTier.name} × ${tickets}`,
        order_id: data.orderId,
        prefill: {
          name: 'Test User',
          email: 'test@example.com',
          contact: '9999999999',
        },
        handler: async (response: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          try {
            await apiClient.post('/api/payments/verify', response);
            window.location.href = `/payment/success?booking_id=${data.bookingId}`;
          } catch {
            setError('Payment verification failed. Contact support.');
          }
        },
        modal: {
          ondismiss: () => setLoading(false),
        },
        theme: { color: '#4F46E5' },
      };

      const rzp = new (window as any).Razorpay(options);
      rzp.open();
      return; // Don't set loading false — Razorpay popup handles it
    } catch (err: any) {
      setError(err.response?.data?.message || 'Booking failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md mx-4 p-6" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-xl font-bold text-gray-900 mb-1">{event.name}</h2>
        <p className="text-sm text-gray-500 mb-4">
          {event.venue}, {event.city} · {new Date(event.dateTime).toLocaleDateString()}
        </p>

        {error && (
          <div className="mb-4 p-3 bg-red-100 text-red-700 rounded-lg text-sm" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {/* Tier Selection */}
          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">Select Tier</label>
            <div className="space-y-2">
              {availableTiers.map((tier) => (
                <label
                  key={tier.id}
                  className={`flex items-center justify-between p-3 rounded-lg border-2 cursor-pointer transition ${
                    selectedTier?.id === tier.id
                      ? 'border-indigo-600 bg-indigo-50'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="tier"
                      checked={selectedTier?.id === tier.id}
                      onChange={() => handleTierChange(tier)}
                      className="text-indigo-600"
                    />
                    <span className="font-medium text-gray-900">
                      {tierEmoji[tier.name]} {tier.name}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="font-semibold text-gray-900">₹{Number(tier.price).toFixed(0)}</span>
                    <span className="text-xs text-gray-400 ml-2">{tier.availableSeats} left</span>
                  </div>
                </label>
              ))}
            </div>
          </div>

          {/* Ticket Count */}
          {selectedTier && (
            <>
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Number of Tickets
                </label>
                <input
                  type="number"
                  min={1}
                  max={maxTickets}
                  value={tickets}
                  onChange={(e) => setTickets(Math.max(1, Math.min(maxTickets, parseInt(e.target.value) || 1)))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="mb-4 p-3 bg-gray-50 rounded-lg">
                <div className="flex justify-between text-sm text-gray-600 mb-1">
                  <span>{selectedTier.name} × {tickets}</span>
                  <span>₹{price.toFixed(0)} each</span>
                </div>
                <div className="flex justify-between text-lg font-bold text-gray-900">
                  <span>Total</span>
                  <span>₹{totalPrice.toFixed(0)}</span>
                </div>
              </div>
            </>
          )}

          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 bg-gray-200 text-gray-700 px-4 py-2.5 rounded-lg text-sm font-medium hover:bg-gray-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || !selectedTier}
              className="flex-1 bg-indigo-600 text-white px-4 py-2.5 rounded-lg text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50"
            >
              {loading ? 'Processing...' : `Pay ₹${totalPrice.toFixed(0)}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
