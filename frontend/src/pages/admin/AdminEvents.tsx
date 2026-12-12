import { useEffect, useState } from 'react';
import apiClient from '../../api/client';

interface Event {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  city: string;
  category: string;
  dateTime: string;
  ticketPrice: string;
  seatsAvailable: number;
}

const categories = ['CONCERT', 'CONFERENCE', 'SPORTS', 'THEATRE'];

const emptyForm = {
  eventCode: '',
  name: '',
  venue: '',
  city: '',
  category: 'CONCERT',
  dateTime: '',
  ticketPrice: '',
  seatsAvailable: '',
};

export default function AdminEvents() {
  const [events, setEvents] = useState<Event[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [addSeatsId, setAddSeatsId] = useState<string | null>(null);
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

    const payload = {
      ...form,
      ticketPrice: parseFloat(form.ticketPrice),
      seatsAvailable: parseInt(form.seatsAvailable, 10),
    };

    try {
      if (editingId) {
        await apiClient.put(`/api/events/${editingId}`, payload);
        setMessage({ type: 'success', text: 'Event updated successfully' });
      } else {
        await apiClient.post('/api/events', payload);
        setMessage({ type: 'success', text: 'Event created successfully' });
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
    setForm({
      eventCode: event.eventCode,
      name: event.name,
      venue: event.venue,
      city: event.city,
      category: event.category,
      dateTime: event.dateTime.slice(0, 16),
      ticketPrice: String(event.ticketPrice),
      seatsAvailable: String(event.seatsAvailable),
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Delete event "${name}"? This cannot be undone.`)) return;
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
    if (!seats || seats < 1) return;
    try {
      await apiClient.post(`/api/events/${eventId}/add-seats`, { seats });
      setMessage({ type: 'success', text: `${seats} seats added` });
      setAddSeatsId(null);
      setAddSeatsCount('');
      fetchEvents();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to add seats' });
    }
  };

  const cancelEdit = () => {
    setEditingId(null);
    setForm(emptyForm);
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
        <h2 className="text-lg font-semibold mb-4">
          {editingId ? '✏️ Edit Event' : '➕ Add New Event'}
        </h2>
        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Event Name</label>
            <input type="text" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500" placeholder="Rock Festival 2024" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Venue</label>
            <input type="text" required value={form.venue} onChange={(e) => setForm({ ...form, venue: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500" placeholder="Madison Square Garden" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">City</label>
            <input type="text" required value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500" placeholder="New York" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
            <select required value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500">
              {categories.map((c) => (<option key={c} value={c}>{c.charAt(0) + c.slice(1).toLowerCase()}</option>))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Date & Time</label>
            <input type="datetime-local" required value={form.dateTime} onChange={(e) => setForm({ ...form, dateTime: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Ticket Price (₹)</label>
            <input type="number" required min="0" step="0.01" value={form.ticketPrice} onChange={(e) => setForm({ ...form, ticketPrice: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500" placeholder="29.99" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Total Seats</label>
            <input type="number" required min="1" value={form.seatsAvailable} onChange={(e) => setForm({ ...form, seatsAvailable: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500" placeholder="500" />
          </div>
          <div className="flex items-end gap-2">
            <button type="submit" className="bg-indigo-600 text-white px-6 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700 transition-colors">
              {editingId ? 'Update Event' : 'Create Event'}
            </button>
            {editingId && (
              <button type="button" onClick={cancelEdit} className="bg-gray-200 text-gray-700 px-4 py-2 rounded-lg text-sm hover:bg-gray-300">
                Cancel
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Events List */}
      <div className="bg-white rounded-xl shadow-sm">
        <div className="px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">All Events ({events.length})</h2>
        </div>
        {loading ? (
          <div className="p-8 text-center text-gray-400">Loading...</div>
        ) : events.length === 0 ? (
          <div className="p-8 text-center text-gray-400">No events yet. Create your first event above.</div>
        ) : (
          <div className="divide-y divide-gray-200">
            {events.map((event) => (
              <div key={event.id} className="px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="font-semibold text-gray-900">{event.name}</h3>
                    <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${categoryColor[event.category] || ''}`}>
                      {event.category}
                    </span>
                  </div>
                  <p className="text-sm text-gray-500">
                    {event.venue}, {event.city} · {new Date(event.dateTime).toLocaleDateString()} · ₹{Number(event.ticketPrice).toFixed(2)} · {event.seatsAvailable} seats
                  </p>
                  <p className="text-xs text-gray-400 font-mono">Code: {event.eventCode}</p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {addSeatsId === event.id ? (
                    <div className="flex items-center gap-1">
                      <input type="number" min="1" value={addSeatsCount} onChange={(e) => setAddSeatsCount(e.target.value)}
                        className="w-20 border rounded px-2 py-1 text-sm" placeholder="50" />
                      <button onClick={() => handleAddSeats(event.id)} className="bg-green-600 text-white px-3 py-1 rounded text-sm hover:bg-green-700">Add</button>
                      <button onClick={() => { setAddSeatsId(null); setAddSeatsCount(''); }} className="text-gray-500 text-sm hover:text-gray-700">✕</button>
                    </div>
                  ) : (
                    <button onClick={() => setAddSeatsId(event.id)} className="bg-green-50 text-green-700 px-3 py-1 rounded-lg text-sm font-medium hover:bg-green-100">
                      + Seats
                    </button>
                  )}
                  <button onClick={() => handleEdit(event)} className="bg-indigo-50 text-indigo-700 px-3 py-1 rounded-lg text-sm font-medium hover:bg-indigo-100">
                    Edit
                  </button>
                  <button onClick={() => handleDelete(event.id, event.name)} className="bg-red-50 text-red-700 px-3 py-1 rounded-lg text-sm font-medium hover:bg-red-100">
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
