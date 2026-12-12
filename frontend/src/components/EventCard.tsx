import type { MouseEvent } from 'react';

export interface EventData {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  city: string;
  category: 'CONCERT' | 'CONFERENCE' | 'SPORTS' | 'THEATRE';
  dateTime: string;
  ticketPrice: number | string;
  seatsAvailable: number;
}

interface EventCardProps {
  event: EventData;
  onBook: (event: EventData) => void;
}

const categoryColors: Record<EventData['category'], string> = {
  CONCERT: 'bg-purple-100 text-purple-800',
  CONFERENCE: 'bg-blue-100 text-blue-800',
  SPORTS: 'bg-green-100 text-green-800',
  THEATRE: 'bg-red-100 text-red-800',
};

const categoryLabels: Record<EventData['category'], string> = {
  CONCERT: 'Concert',
  CONFERENCE: 'Conference',
  SPORTS: 'Sports',
  THEATRE: 'Theatre',
};

export default function EventCard({ event, onBook }: EventCardProps) {
  const isPast = new Date(event.dateTime) < new Date();
  const isSoldOut = event.seatsAvailable === 0;
  const isDisabled = isPast || isSoldOut;

  function handleBookClick(e: MouseEvent) {
    e.preventDefault();
    if (!isDisabled) {
      onBook(event);
    }
  }

  const formattedDate = new Date(event.dateTime).toLocaleDateString('en-US', {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const formattedTime = new Date(event.dateTime).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const price = Number(event.ticketPrice);

  function getButtonText(): string {
    if (isSoldOut) return 'Sold Out';
    if (isPast) return 'Event Passed';
    return 'Book';
  }

  return (
    <div className="bg-white rounded-xl shadow-md overflow-hidden hover:shadow-lg transition-shadow">
      <div className="p-5">
        {/* Category badge */}
        <span
          className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold ${categoryColors[event.category]}`}
        >
          {categoryLabels[event.category]}
        </span>

        {/* Event name */}
        <h3 className="mt-2 text-lg font-bold text-gray-900 truncate">
          {event.name}
        </h3>

        {/* Venue and city */}
        <p className="mt-1 text-sm text-gray-600">
          {event.venue} &middot; {event.city}
        </p>

        {/* Date and time */}
        <p className="mt-1 text-sm text-gray-500">
          {formattedDate} at {formattedTime}
        </p>

        {/* Price and seats */}
        <div className="mt-3 flex items-center justify-between">
          <span className="text-lg font-semibold text-gray-900">
            ₹{price.toFixed(2)}
          </span>
          <span
            className={`text-sm font-medium ${isSoldOut ? 'text-red-600' : 'text-gray-500'}`}
          >
            {isSoldOut
              ? 'No seats left'
              : `${event.seatsAvailable} seats left`}
          </span>
        </div>

        {/* Book button */}
        <button
          type="button"
          onClick={handleBookClick}
          disabled={isDisabled}
          className={`mt-4 w-full rounded-lg px-4 py-2.5 text-sm font-semibold transition ${
            isDisabled
              ? 'bg-gray-200 text-gray-500 cursor-not-allowed'
              : 'bg-indigo-600 text-white hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:ring-offset-2'
          }`}
        >
          {getButtonText()}
        </button>
      </div>
    </div>
  );
}
