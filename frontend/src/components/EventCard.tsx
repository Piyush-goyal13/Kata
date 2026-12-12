import { useMemo } from 'react';

export interface SeatTier {
  id: string;
  name: 'SILVER' | 'GOLD' | 'DIAMOND';
  price: string | number;
  totalSeats: number;
  availableSeats: number;
}

export interface EventData {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  city: string;
  category: 'CONCERT' | 'CONFERENCE' | 'SPORTS' | 'THEATRE';
  dateTime: string;
  tiers: SeatTier[];
}

const categoryColors: Record<string, string> = {
  CONCERT: 'bg-purple-100 text-purple-800',
  CONFERENCE: 'bg-blue-100 text-blue-800',
  SPORTS: 'bg-green-100 text-green-800',
  THEATRE: 'bg-red-100 text-red-800',
};

const categoryLabels: Record<string, string> = {
  CONCERT: 'Concert',
  CONFERENCE: 'Conference',
  SPORTS: 'Sports',
  THEATRE: 'Theatre',
};

const tierColors: Record<string, string> = {
  DIAMOND: 'text-cyan-600',
  GOLD: 'text-yellow-600',
  SILVER: 'text-gray-500',
};

interface EventCardProps {
  event: EventData;
  onBook: (event: EventData) => void;
}

export default function EventCard({ event, onBook }: EventCardProps) {
  const isPast = new Date(event.dateTime) < new Date();
  const totalAvailable = event.tiers.reduce((sum, t) => sum + t.availableSeats, 0);
  const isSoldOut = totalAvailable === 0;
  const isDisabled = isPast || isSoldOut;

  const lowestPrice = useMemo(() => {
    if (!event.tiers.length) return 0;
    return Math.min(...event.tiers.map((t) => Number(t.price)));
  }, [event.tiers]);

  const handleBookClick = () => {
    if (!isDisabled) onBook(event);
  };

  return (
    <div className="bg-white rounded-xl shadow-sm overflow-hidden hover:shadow-md transition-shadow">
      <div className="p-5">
        <div className="flex items-start justify-between mb-2">
          <h3 className="text-lg font-semibold text-gray-900 leading-tight">{event.name}</h3>
          <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold ${categoryColors[event.category]}`}>
            {categoryLabels[event.category]}
          </span>
        </div>

        <p className="text-sm text-gray-500 mb-1">📍 {event.venue}, {event.city}</p>
        <p className="text-sm text-gray-500 mb-3">
          🗓️ {new Date(event.dateTime).toLocaleDateString()} at{' '}
          {new Date(event.dateTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </p>

        {/* Seat Tiers */}
        <div className="space-y-1 mb-3">
          {event.tiers
            .sort((a, b) => Number(b.price) - Number(a.price))
            .map((tier) => (
              <div key={tier.id} className="flex items-center justify-between text-sm">
                <span className={`font-medium ${tierColors[tier.name] || 'text-gray-600'}`}>
                  {tier.name === 'DIAMOND' ? '💎' : tier.name === 'GOLD' ? '🥇' : '🥈'} {tier.name}
                </span>
                <div className="flex items-center gap-3">
                  <span className="font-semibold text-gray-900">₹{Number(tier.price).toFixed(0)}</span>
                  <span className={`text-xs ${tier.availableSeats === 0 ? 'text-red-500' : 'text-gray-400'}`}>
                    {tier.availableSeats === 0 ? 'Sold out' : `${tier.availableSeats} left`}
                  </span>
                </div>
              </div>
            ))}
        </div>

        <div className="flex items-center justify-between text-sm text-gray-500 mb-3">
          <span>From ₹{lowestPrice.toFixed(0)}</span>
          <span className={isSoldOut ? 'text-red-600 font-medium' : ''}>
            {isSoldOut ? 'No seats left' : `${totalAvailable} seats left`}
          </span>
        </div>

        <button
          onClick={handleBookClick}
          disabled={isDisabled}
          className={`w-full rounded-lg px-4 py-2.5 text-sm font-semibold transition ${
            isDisabled
              ? 'bg-gray-200 text-gray-500 cursor-not-allowed'
              : 'bg-indigo-600 text-white hover:bg-indigo-700'
          }`}
        >
          {isPast ? 'Event Passed' : isSoldOut ? 'Sold Out' : 'Book Now'}
        </button>
      </div>
    </div>
  );
}
