import { useEffect, useState } from 'react';
import apiClient from '../../api/client';

interface SeatTier {
  id: string;
  name: string;
  price: string;
  totalSeats: number;
  availableSeats: number;
}

interface Event {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  city: string;
  category: string;
  dateTime: string;
  tiers: SeatTier[];
}

const categories = ['CONCERT', 'CONFERENCE', 'SPORTS', 'THEATRE'];
const tierEmoji: Record<string, string> = { DIAMOND: '💎', GOLD: '🥇', SILVER: '🥈' };

const emptyForm = {
  name: '',
  venue: '',
  city: '',
  category: 'CONCERT',
  dateTime: '',
  silverPrice: '',
  silverSeats: '',
  goldPrice: '',
  goldSeats: '',
  diamondPrice: '',
  diamondSeats: '',
};

export default function AdminEvents() {
  const [events, setEvents] = useState<Event[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [addSeatsId, setAddSeatsId] = useState<string | null>(null);
  const [addSeatsTierId, setAddSeatsTierId] = useState('');
  const [addSeatsCount, setAddSeatsCount] = useState('');
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchEvents = () => {
    apiClient
      .get('/api/events')
      .then((res) => setEvents(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchEvents(); }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);

    const tiers = [];
    if (form.silverPrice && form.silverSeats) {
      tiers.push({ name: 'SILVER', price: parseFloat(form.silverPrice), totalSeats: parseInt(form.silverSeats, 10) });
    }
    if (form.goldPrice && form.goldSeats) {
      tiers.push({ name: 'GOLD', price: parseFloat(form.goldPrice), totalSeats: parseInt(form.goldSeats, 10) });
    }
    if (form.diamondPrice && form.diamondSeats) {
      tiers.push({ name: 'DIAMOND', price: parseFloat(form.diamondPrice), totalSeats: parseInt(form.diamondSeats, 10) });
    }

    if (tiers.length === 0) {
      setMessage({ type: 'error', text: 'Add at least one seat tier with price and seats' });
      return;
    }

    const payload = {
      name: form.name,
      venue: form.venue,
      city: form.city,
      category: form.category,
      dateTime: new Date(form.dateTime).toISOString(),
      tiers,
    };

    try {
      if (editingId) {
        const { tiers: _, ...eventData } = payload;
        await apiClient.put(`/api/events/${editingId}`, eventData);
        setMessage({ type: 'success', text: 'Event updated' });
      } else {
        await apiClient.post('/api/events', payload);
        setMessage({ type: 'success', text: 'Event created' });
      }
      setForm(emptyForm);
      setEditingId(null);
      fetchEvents();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Operation failed' });
    }
  };

  const handleEdit = (event: Event) => {
    setEditingId(event.id);
    const silver = event.tiers.find((t) => t.name === 'SILVER');
    const gold = event.tiers.find((t) => t.name === 'GOLD');
    const diamond = event.tiers.find((t) => t.name === 'DIAMOND');
    setForm({
      name: event.name,
      venue: event.venue,
      city: event.city,
      category: event.category,
      dateTime: event.dateTime.slice(0, 16),
      silverPrice: silver ? String(silver.price) : '',
      silverSeats: silver ? String(silver.totalSeats) : '',
      goldPrice: gold ? String(gold.price) : '',
      goldSeats: gold ? String(gold.totalSeats) : '',
      diamondPrice: diamond ? String(diamond.price) : '',
      diamondSeats: diamond ? String(diamond.totalSeats) : '',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Delete "${name}"?`)) return;
    try {
      await apiClient.delete(`/api/events/${id}`);
      setMessage({ type: 'success', text: 'Event deleted' });
      fetchEvents();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Delete failed' });
    }
  };

  const handleAddSeats = async (eventId: string) => {
    const seats = parseInt(addSeatsCount, 10);
    if (!seats || seats < 1 || !addSeatsTierId) return;
    try {
      await apiClient.post(`/api/events/${eventId}/add-seats`, { tierId: addSeatsTierId, seats });
      setMessage({ type: 'success', text: `${seats} seats added` });
      setAddSeatsId(null);
      setAddSeatsTierId('');
      setAddSeatsCount('');
      fetchEvents();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Failed' });
    }
  };

  const categoryColor: Record<string, string> = {
    CONCERT: 'bg-purple-100 text-purple-800',
    CONFERENCE: 'bg-blue-100 text-blue-800',
    SPORTS: 'bg-green-100 text-green-800',
    THEATRE: 'bg-red-100 text-red-800',
  };

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Manage Events</h1>

      {message && (
        <div className={`mb-4 p-3 rounded-lg text-sm ${message.type === 'success' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
          {message.text}
        </div>
      )}

      {/* Create / Edit Form */}
      <div className="bg-white rounded-xl shadow-sm p-6 mb-8">
        <h2 className="text-lg font-semibold mb-4">{editingId ? '✏️ Edit Event' : '➕ Add New Event'}</h2>
        <form onSubmit={handleSubmit}>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Event Name</label>
              <input type="text" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" placeholder="Rock Festival 2024" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Venue</label>
              <input type="text" required value={form.venue} onChange={(e) => setForm({ ...form, venue: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" placeholder="Stadium" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">City</label>
              <input type="text" required value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" placeholder="Mumbai" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
              <select required value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm">
                {categories.map((c) => (<option key={c} value={c}>{c.charAt(0) + c.slice(1).toLowerCase()}</option>))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Date & Time</label>
              <input type="datetime-local" required value={form.dateTime} onChange={(e) => setForm({ ...form, dateTime: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
            </div>
          </div>

          {/* Seat Tiers */}
          <div className="mb-6">
            <h3 className="text-sm font-semibold text-gray-700 mb-3">Seat Tiers (fill at least one)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {[
                { key: 'silver', label: '🥈 Silver', priceKey: 'silverPrice', seatsKey: 'silverSeats' },
                { key: 'gold', label: '🥇 Gold', priceKey: 'goldPrice', seatsKey: 'goldSeats' },
                { key: 'diamond', label: '💎 Diamond', priceKey: 'diamondPrice', seatsKey: 'diamondSeats' },
              ].map((tier) => (
                <div key={tier.key} className="border border-gray-200 rounded-lg p-4">
                  <p className="font-medium text-sm mb-2">{tier.label}</p>
                  <div className="space-y-2">
                    <input type="number" min="0" step="0.01" placeholder="Price (₹)"
                      value={(form as any)[tier.priceKey]}
                      onChange={(e) => setForm({ ...form, [tier.priceKey]: e.target.value })}
                      className="w-full border border-gray-300 rounded px-2 py-1.5 text-sm" />
                    <input type="number" min="0" placeholder="Total Seats"
                      value={(form as any)[tier.seatsKey]}
                      onChange={(e) => setForm({ ...form, [tier.seatsKey]: e.target.value })}
                      className="w-full border border-gray-300 rounded px-2 py-1.5 text-sm" />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex gap-2">
            <button type="submit" className="bg-indigo-600 text-white px-6 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700">
              {editingId ? 'Update Event' : 'Create Event'}
            </button>
            {editingId && (
              <button type="button" onClick={() => { setEditingId(null); setForm(emptyForm); }}
                className="bg-gray-200 text-gray-700 px-4 py-2 rounded-lg text-sm hover:bg-gray-300">Cancel</button>
            )}
          </div>
        </form>
      </div>

      {/* Events List */}
      <div className="bg-white rounded-xl shadow-sm">
        <div className="px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold">All Events ({events.length})</h2>
        </div>
        {loading ? (
          <div className="p-8 text-center text-gray-400">Loading...</div>
        ) : events.length === 0 ? (
          <div className="p-8 text-center text-gray-400">No events yet.</div>
        ) : (
          <div className="divide-y divide-gray-200">
            {events.map((event) => (
              <div key={event.id} className="px-6 py-4">
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <h3 className="font-semibold text-gray-900">{event.name}</h3>
                      <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${categoryColor[event.category] || ''}`}>
                        {event.category}
                      </span>
                    </div>
                    <p className="text-sm text-gray-500 mb-2">
                      {event.venue}, {event.city} · {new Date(event.dateTime).toLocaleDateString()}
                    </p>

                    {/* Tier breakdown */}
                    <div className="flex flex-wrap gap-3 text-xs">
                      {event.tiers
                        .sort((a, b) => Number(b.price) - Number(a.price))
                        .map((tier) => (
                          <span key={tier.id} className="bg-gray-100 px-2 py-1 rounded">
                            {tierEmoji[tier.name]} {tier.name}: ₹{Number(tier.price).toFixed(0)} ({tier.availableSeats}/{tier.totalSeats})
                          </span>
                        ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    {addSeatsId === event.id ? (
                      <div className="flex items-center gap-1">
                        <select value={addSeatsTierId} onChange={(e) => setAddSeatsTierId(e.target.value)}
                          className="border rounded px-2 py-1 text-sm">
                          <option value="">Tier</option>
                          {event.tiers.map((t) => (
                            <option key={t.id} value={t.id}>{t.name}</option>
                          ))}
                        </select>
                        <input type="number" min="1" value={addSeatsCount} onChange={(e) => setAddSeatsCount(e.target.value)}
                          className="w-16 border rounded px-2 py-1 text-sm" placeholder="50" />
                        <button onClick={() => handleAddSeats(event.id)} className="bg-green-600 text-white px-3 py-1 rounded text-sm">Add</button>
                        <button onClick={() => setAddSeatsId(null)} className="text-gray-500 text-sm">✕</button>
                      </div>
                    ) : (
                      <button onClick={() => setAddSeatsId(event.id)} className="bg-green-50 text-green-700 px-3 py-1 rounded-lg text-sm font-medium hover:bg-green-100">
                        + Seats
                      </button>
                    )}
                    <button onClick={() => handleEdit(event)} className="bg-indigo-50 text-indigo-700 px-3 py-1 rounded-lg text-sm font-medium hover:bg-indigo-100">Edit</button>
                    <button onClick={() => handleDelete(event.id, event.name)} className="bg-red-50 text-red-700 px-3 py-1 rounded-lg text-sm font-medium hover:bg-red-100">Delete</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
