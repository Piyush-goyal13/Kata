import { useState, useEffect, useCallback } from 'react';
import type { FormEvent } from 'react';
import { useAuth } from '../contexts/AuthContext';
import apiClient from '../api/client';
import EventCard from '../components/EventCard';
import BookingModal from '../components/BookingModal';
import type { EventData } from '../components/EventCard';

const CATEGORIES = ['CONCERT', 'CONFERENCE', 'SPORTS', 'THEATRE'] as const;

interface Filters {
  name: string;
  venue: string;
  city: string;
  category: string;
  startDate: string;
  endDate: string;
  minPrice: string;
  maxPrice: string;
}

const emptyFilters: Filters = {
  name: '',
  venue: '',
  city: '',
  category: '',
  startDate: '',
  endDate: '',
  minPrice: '',
  maxPrice: '',
};

export default function DashboardPage() {
  const { user, updatePreferredCity } = useAuth();

  const [events, setEvents] = useState<EventData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedCity, setSelectedCity] = useState(
    user?.preferredCity ?? '',
  );
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [isSearchActive, setIsSearchActive] = useState(false);
  const [bookingEvent, setBookingEvent] = useState<EventData | null>(null);

  // Derive unique cities from events for city selectors
  const cities = Array.from(new Set(events.map((e) => e.city))).sort();

  const fetchDashboardEvents = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = selectedCity ? { city: selectedCity } : {};
      const res = await apiClient.get<EventData[]>('/api/events/dashboard', {
        params,
      });
      setEvents(res.data);
    } catch {
      setError('Failed to load events.');
    } finally {
      setLoading(false);
    }
  }, [selectedCity]);

  const fetchSearchEvents = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params: Record<string, string> = {};
      if (filters.name) params.name = filters.name;
      if (filters.venue) params.venue = filters.venue;
      if (filters.city) params.city = filters.city;
      if (filters.category) params.category = filters.category;
      if (filters.startDate) params.startDate = filters.startDate;
      if (filters.endDate) params.endDate = filters.endDate;
      if (filters.minPrice) params.minPrice = filters.minPrice;
      if (filters.maxPrice) params.maxPrice = filters.maxPrice;

      const res = await apiClient.get<EventData[]>('/api/events/search', {
        params,
      });
      setEvents(res.data);
    } catch {
      setError('Failed to search events.');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  // Load dashboard events on mount and when preferred city changes
  useEffect(() => {
    if (!isSearchActive) {
      fetchDashboardEvents();
    }
  }, [fetchDashboardEvents, isSearchActive]);

  async function handleCityChange(city: string) {
    setSelectedCity(city);
    try {
      await updatePreferredCity(city);
    } catch {
      // Silently handle — UI still reflects the selection
    }
  }

  function handleFilterChange(field: keyof Filters, value: string) {
    setFilters((prev) => ({ ...prev, [field]: value }));
  }

  function handleSearch(e: FormEvent) {
    e.preventDefault();
    setIsSearchActive(true);
    fetchSearchEvents();
  }

  function handleClearFilters() {
    setFilters(emptyFilters);
    setIsSearchActive(false);
  }

  function handleBook(event: EventData) {
    setBookingEvent(event);
  }

  function handleCloseModal() {
    setBookingEvent(null);
  }

  // Split events into suggested (preferred city) and the rest
  const suggestedEvents = selectedCity
    ? events.filter(
        (e) => e.city.toLowerCase() === selectedCity.toLowerCase(),
      )
    : [];
  const otherEvents = selectedCity
    ? events.filter(
        (e) => e.city.toLowerCase() !== selectedCity.toLowerCase(),
      )
    : events;

  return (
    <>
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <h1 className="text-2xl font-bold text-gray-900 mb-6">Event Dashboard</h1>

        {/* City selector */}
        <div className="mb-6">
          <label
            htmlFor="preferred-city"
            className="block text-sm font-medium text-gray-700 mb-1"
          >
            Your City
          </label>
          <select
            id="preferred-city"
            value={selectedCity}
            onChange={(e) => handleCityChange(e.target.value)}
            className="rounded-lg border border-gray-300 px-3 py-2 text-gray-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none transition w-full max-w-xs"
          >
            <option value="">All cities</option>
            {cities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        {/* Search / Filter bar */}
        <form
          onSubmit={handleSearch}
          className="mb-8 bg-white rounded-xl shadow-sm p-4 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              type="text"
              placeholder="Search by name…"
              value={filters.name}
              onChange={(e) => handleFilterChange('name', e.target.value)}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none transition"
              aria-label="Search by name"
            />
            <input
              type="text"
              placeholder="Venue"
              value={filters.venue}
              onChange={(e) => handleFilterChange('venue', e.target.value)}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none transition"
              aria-label="Filter by venue"
            />
            <select
              value={filters.city}
              onChange={(e) => handleFilterChange('city', e.target.value)}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none transition"
              aria-label="Filter by city"
            >
              <option value="">All cities</option>
              {cities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              value={filters.category}
              onChange={(e) => handleFilterChange('category', e.target.value)}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none transition"
              aria-label="Filter by category"
            >
              <option value="">All categories</option>
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat.charAt(0) + cat.slice(1).toLowerCase()}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              type="date"
              value={filters.startDate}
              onChange={(e) => handleFilterChange('startDate', e.target.value)}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none transition"
              aria-label="Start date"
            />
            <input
              type="date"
              value={filters.endDate}
              onChange={(e) => handleFilterChange('endDate', e.target.value)}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none transition"
              aria-label="End date"
            />
            <input
              type="number"
              placeholder="Min price"
              value={filters.minPrice}
              onChange={(e) => handleFilterChange('minPrice', e.target.value)}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none transition"
              aria-label="Min price"
              min="0"
            />
            <input
              type="number"
              placeholder="Max price"
              value={filters.maxPrice}
              onChange={(e) => handleFilterChange('maxPrice', e.target.value)}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none transition"
              aria-label="Max price"
              min="0"
            />
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:ring-offset-2 transition"
            >
              Search
            </button>
            {isSearchActive && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="rounded-lg bg-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-300 transition"
              >
                Clear Filters
              </button>
            )}
          </div>
        </form>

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
            <p className="text-gray-500">Loading events…</p>
          </div>
        )}

        {/* Events */}
        {!loading && !error && (
          <>
            {/* Suggested events section */}
            {suggestedEvents.length > 0 && !isSearchActive && (
              <section className="mb-8">
                <h2 className="text-xl font-bold text-gray-900 mb-4">
                  Suggested for You
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {suggestedEvents.map((event) => (
                    <EventCard
                      key={event.id}
                      event={event}
                      onBook={handleBook}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* All events section */}
            <section>
              <h2 className="text-xl font-bold text-gray-900 mb-4">
                {isSearchActive
                  ? 'Search Results'
                  : suggestedEvents.length > 0
                    ? 'All Events'
                    : 'Upcoming Events'}
              </h2>
              {(isSearchActive ? events : otherEvents).length === 0 ? (
                <p className="text-gray-500 text-center py-8">
                  No events found.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {(isSearchActive ? events : otherEvents).map((event) => (
                    <EventCard
                      key={event.id}
                      event={event}
                      onBook={handleBook}
                    />
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </main>

      {/* Booking Modal */}
      {bookingEvent && (
        <BookingModal
          event={bookingEvent}
          isOpen={!!bookingEvent}
          onClose={handleCloseModal}
        />
      )}
    </>
  );
}
