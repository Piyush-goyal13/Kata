import { useState, useEffect, useCallback } from 'react';
import type { FormEvent } from 'react';
import { useAuth } from '../contexts/AuthContext';
import apiClient from '../api/client';
import type { EventData } from '../components/EventCard';

const CATEGORIES = ['CONCERT', 'CONFERENCE', 'SPORTS', 'THEATRE'] as const;

interface EventFormData {
  eventCode: string;
  name: string;
  venue: string;
  city: string;
  category: string;
  dateTime: string;
  ticketPrice: string;
  seatsAvailable: string;
}

const emptyForm: EventFormData = {
  eventCode: '',
  name: '',
  venue: '',
  city: '',
  category: '',
  dateTime: '',
  ticketPrice: '',
  seatsAvailable: '',
};

export default function AdminPage() {
  const { isAdmin } = useAuth();

  const [activeTab, setActiveTab] = useState<'create' | 'manage'>('create');

  // Create event state
  const [createForm, setCreateForm] = useState<EventFormData>(emptyForm);
  const [createLoading, setCreateLoading] = useState(false);
  const [createMessage, setCreateMessage] = useState('');
  const [createError, setCreateError] = useState('');

  // Manage events state
  const [events, setEvents] = useState<EventData[]>([]);
  const [manageLoading, setManageLoading] = useState(false);
  const [manageError, setManageError] = useState('');

  // Edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<EventFormData>(emptyForm);
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState('');

  // Delete confirmation state
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  // Add seats state
  const [addSeatsId, setAddSeatsId] = useState<string | null>(null);
  const [addSeatsCount, setAddSeatsCount] = useState('');
  const [addSeatsLoading, setAddSeatsLoading] = useState(false);
  const [addSeatsError, setAddSeatsError] = useState('');

  // Access denied for non-admin
  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-gray-900 mb-2">
            Access Denied
          </h1>
          <p className="text-gray-600">
            You do not have permission to view this page.
          </p>
        </div>
      </div>
    );
  }

  const fetchEvents = useCallback(async () => {
    setManageLoading(true);
    setManageError('');
    try {
      const res = await apiClient.get<EventData[]>('/api/events');
      setEvents(res.data);
    } catch {
      setManageError('Failed to load events.');
    } finally {
      setManageLoading(false);
    }
  }, []);

  // Fetch events when switching to manage tab
  useEffect(() => {
    if (activeTab === 'manage') {
      fetchEvents();
    }
  }, [activeTab, fetchEvents]);

  // --- Create Event ---

  function handleCreateChange(
    field: keyof EventFormData,
    value: string,
  ) {
    setCreateForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleCreateSubmit(e: FormEvent) {
    e.preventDefault();
    setCreateLoading(true);
    setCreateMessage('');
    setCreateError('');

    try {
      await apiClient.post('/api/events', {
        eventCode: createForm.eventCode,
        name: createForm.name,
        venue: createForm.venue,
        city: createForm.city,
        category: createForm.category,
        dateTime: new Date(createForm.dateTime).toISOString(),
        ticketPrice: Number(createForm.ticketPrice),
        seatsAvailable: Number(createForm.seatsAvailable),
      });
      setCreateMessage('Event created successfully!');
      setCreateForm(emptyForm);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data
          ?.error ?? 'Failed to create event.';
      setCreateError(msg);
    } finally {
      setCreateLoading(false);
    }
  }

  // --- Edit Event ---

  function startEditing(event: EventData) {
    setEditingId(event.id);
    setEditError('');

    // Convert dateTime to datetime-local format
    const dt = new Date(event.dateTime);
    const localDt = new Date(dt.getTime() - dt.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);

    setEditForm({
      eventCode: event.eventCode,
      name: event.name,
      venue: event.venue,
      city: event.city,
      category: event.category,
      dateTime: localDt,
      ticketPrice: String(event.ticketPrice),
      seatsAvailable: String(event.seatsAvailable),
    });
  }

  function cancelEditing() {
    setEditingId(null);
    setEditError('');
  }

  function handleEditChange(field: keyof EventFormData, value: string) {
    setEditForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleEditSubmit(e: FormEvent) {
    e.preventDefault();
    if (!editingId) return;

    setEditLoading(true);
    setEditError('');

    try {
      await apiClient.put(`/api/events/${editingId}`, {
        eventCode: editForm.eventCode,
        name: editForm.name,
        venue: editForm.venue,
        city: editForm.city,
        category: editForm.category,
        dateTime: new Date(editForm.dateTime).toISOString(),
        ticketPrice: Number(editForm.ticketPrice),
        seatsAvailable: Number(editForm.seatsAvailable),
      });
      setEditingId(null);
      await fetchEvents();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data
          ?.error ?? 'Failed to update event.';
      setEditError(msg);
    } finally {
      setEditLoading(false);
    }
  }

  // --- Delete Event ---

  async function handleDelete(id: string) {
    setDeleteLoading(true);
    try {
      await apiClient.delete(`/api/events/${id}`);
      setDeletingId(null);
      await fetchEvents();
    } catch {
      setManageError('Failed to delete event.');
    } finally {
      setDeleteLoading(false);
    }
  }

  // --- Add Seats ---

  async function handleAddSeats(e: FormEvent) {
    e.preventDefault();
    if (!addSeatsId) return;

    setAddSeatsLoading(true);
    setAddSeatsError('');

    try {
      await apiClient.post(`/api/events/${addSeatsId}/add-seats`, {
        seats: Number(addSeatsCount),
      });
      setAddSeatsId(null);
      setAddSeatsCount('');
      await fetchEvents();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data
          ?.error ?? 'Failed to add seats.';
      setAddSeatsError(msg);
    } finally {
      setAddSeatsLoading(false);
    }
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Admin Panel</h1>
        {/* Tabs */}
        <div className="border-b border-gray-200 mb-6">
          <nav className="-mb-px flex gap-6" aria-label="Tabs">
            <button
              type="button"
              onClick={() => setActiveTab('create')}
              className={`pb-3 text-sm font-semibold border-b-2 transition ${
                activeTab === 'create'
                  ? 'border-indigo-600 text-indigo-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              Create Event
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('manage')}
              className={`pb-3 text-sm font-semibold border-b-2 transition ${
                activeTab === 'manage'
                  ? 'border-indigo-600 text-indigo-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              Manage Events
            </button>
          </nav>
        </div>

        {/* Create Event Tab */}
        {activeTab === 'create' && (
          <div className="bg-white rounded-xl shadow-sm p-6 max-w-2xl">
            <h2 className="text-lg font-bold text-gray-900 mb-4">
              Create New Event
            </h2>

            {createMessage && (
              <div
                role="status"
                className="mb-4 rounded-lg bg-green-50 border border-green-200 p-3 text-sm text-green-700"
              >
                {createMessage}
              </div>
            )}

            {createError && (
              <div
                role="alert"
                className="mb-4 rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700"
              >
                {createError}
              </div>
            )}

            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="create-eventCode"
                    className="block text-sm font-medium text-gray-700 mb-1"
                  >
                    Event Code
                  </label>
                  <input
                    id="create-eventCode"
                    type="text"
                    required
                    value={createForm.eventCode}
                    onChange={(e) =>
                      handleCreateChange('eventCode', e.target.value)
                    }
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 placeholder-gray-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none transition"
                  />
                </div>

                <div>
                  <label
                    htmlFor="create-name"
                    className="block text-sm font-medium text-gray-700 mb-1"
                  >
                    Name
                  </label>
                  <input
                    id="create-name"
                    type="text"
                    required
                    value={createForm.name}
                    onChange={(e) =>
                      handleCreateChange('name', e.target.value)
                    }
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 placeholder-gray-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none transition"
                  />
                </div>

                <div>
                  <label
                    htmlFor="create-venue"
                    className="block text-sm font-medium text-gray-700 mb-1"
                  >
                    Venue
                  </label>
                  <input
                    id="create-venue"
                    type="text"
                    required
                    value={createForm.venue}
                    onChange={(e) =>
                      handleCreateChange('venue', e.target.value)
                    }
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 placeholder-gray-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none transition"
                  />
                </div>

                <div>
                  <label
                    htmlFor="create-city"
                    className="block text-sm font-medium text-gray-700 mb-1"
                  >
                    City
                  </label>
                  <input
                    id="create-city"
                    type="text"
                    required
                    value={createForm.city}
                    onChange={(e) =>
                      handleCreateChange('city', e.target.value)
                    }
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 placeholder-gray-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none transition"
                  />
                </div>

                <div>
                  <label
                    htmlFor="create-category"
                    className="block text-sm font-medium text-gray-700 mb-1"
                  >
                    Category
                  </label>
                  <select
                    id="create-category"
                    required
                    value={createForm.category}
                    onChange={(e) =>
                      handleCreateChange('category', e.target.value)
                    }
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none transition"
                  >
                    <option value="">Select category</option>
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat.charAt(0) + cat.slice(1).toLowerCase()}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="create-dateTime"
                    className="block text-sm font-medium text-gray-700 mb-1"
                  >
                    Date &amp; Time
                  </label>
                  <input
                    id="create-dateTime"
                    type="datetime-local"
                    required
                    value={createForm.dateTime}
                    onChange={(e) =>
                      handleCreateChange('dateTime', e.target.value)
                    }
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none transition"
                  />
                </div>

                <div>
                  <label
                    htmlFor="create-ticketPrice"
                    className="block text-sm font-medium text-gray-700 mb-1"
                  >
                    Ticket Price ($)
                  </label>
                  <input
                    id="create-ticketPrice"
                    type="number"
                    required
                    min="0"
                    step="0.01"
                    value={createForm.ticketPrice}
                    onChange={(e) =>
                      handleCreateChange('ticketPrice', e.target.value)
                    }
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 placeholder-gray-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none transition"
                  />
                </div>

                <div>
                  <label
                    htmlFor="create-seatsAvailable"
                    className="block text-sm font-medium text-gray-700 mb-1"
                  >
                    Seats Available
                  </label>
                  <input
                    id="create-seatsAvailable"
                    type="number"
                    required
                    min="0"
                    step="1"
                    value={createForm.seatsAvailable}
                    onChange={(e) =>
                      handleCreateChange('seatsAvailable', e.target.value)
                    }
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 placeholder-gray-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none transition"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={createLoading}
                className="rounded-lg bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed transition"
              >
                {createLoading ? 'Creating…' : 'Create Event'}
              </button>
            </form>
          </div>
        )}

        {/* Manage Events Tab */}
        {activeTab === 'manage' && (
          <div>
            {manageError && (
              <div
                role="alert"
                className="mb-4 rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700"
              >
                {manageError}
              </div>
            )}

            {manageLoading && (
              <p className="text-gray-500 text-center py-8">
                Loading events…
              </p>
            )}

            {!manageLoading && events.length === 0 && (
              <p className="text-gray-500 text-center py-8">
                No events found.
              </p>
            )}

            {!manageLoading && events.length > 0 && (
              <div className="space-y-4">
                {events.map((event) => (
                  <div
                    key={event.id}
                    className="bg-white rounded-xl shadow-sm p-5"
                    data-testid={`event-row-${event.id}`}
                  >
                    {editingId === event.id ? (
                      /* Edit form */
                      <form onSubmit={handleEditSubmit} className="space-y-4">
                        <h3 className="text-md font-bold text-gray-900">
                          Edit Event
                        </h3>

                        {editError && (
                          <div
                            role="alert"
                            className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700"
                          >
                            {editError}
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                          <div>
                            <label
                              htmlFor={`edit-eventCode-${event.id}`}
                              className="block text-sm font-medium text-gray-700 mb-1"
                            >
                              Event Code
                            </label>
                            <input
                              id={`edit-eventCode-${event.id}`}
                              type="text"
                              required
                              value={editForm.eventCode}
                              onChange={(e) =>
                                handleEditChange('eventCode', e.target.value)
                              }
                              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none transition"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor={`edit-name-${event.id}`}
                              className="block text-sm font-medium text-gray-700 mb-1"
                            >
                              Name
                            </label>
                            <input
                              id={`edit-name-${event.id}`}
                              type="text"
                              required
                              value={editForm.name}
                              onChange={(e) =>
                                handleEditChange('name', e.target.value)
                              }
                              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none transition"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor={`edit-venue-${event.id}`}
                              className="block text-sm font-medium text-gray-700 mb-1"
                            >
                              Venue
                            </label>
                            <input
                              id={`edit-venue-${event.id}`}
                              type="text"
                              required
                              value={editForm.venue}
                              onChange={(e) =>
                                handleEditChange('venue', e.target.value)
                              }
                              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none transition"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor={`edit-city-${event.id}`}
                              className="block text-sm font-medium text-gray-700 mb-1"
                            >
                              City
                            </label>
                            <input
                              id={`edit-city-${event.id}`}
                              type="text"
                              required
                              value={editForm.city}
                              onChange={(e) =>
                                handleEditChange('city', e.target.value)
                              }
                              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none transition"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor={`edit-category-${event.id}`}
                              className="block text-sm font-medium text-gray-700 mb-1"
                            >
                              Category
                            </label>
                            <select
                              id={`edit-category-${event.id}`}
                              required
                              value={editForm.category}
                              onChange={(e) =>
                                handleEditChange('category', e.target.value)
                              }
                              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none transition"
                            >
                              <option value="">Select category</option>
                              {CATEGORIES.map((cat) => (
                                <option key={cat} value={cat}>
                                  {cat.charAt(0) + cat.slice(1).toLowerCase()}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label
                              htmlFor={`edit-dateTime-${event.id}`}
                              className="block text-sm font-medium text-gray-700 mb-1"
                            >
                              Date &amp; Time
                            </label>
                            <input
                              id={`edit-dateTime-${event.id}`}
                              type="datetime-local"
                              required
                              value={editForm.dateTime}
                              onChange={(e) =>
                                handleEditChange('dateTime', e.target.value)
                              }
                              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none transition"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor={`edit-ticketPrice-${event.id}`}
                              className="block text-sm font-medium text-gray-700 mb-1"
                            >
                              Ticket Price ($)
                            </label>
                            <input
                              id={`edit-ticketPrice-${event.id}`}
                              type="number"
                              required
                              min="0"
                              step="0.01"
                              value={editForm.ticketPrice}
                              onChange={(e) =>
                                handleEditChange('ticketPrice', e.target.value)
                              }
                              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none transition"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor={`edit-seatsAvailable-${event.id}`}
                              className="block text-sm font-medium text-gray-700 mb-1"
                            >
                              Seats Available
                            </label>
                            <input
                              id={`edit-seatsAvailable-${event.id}`}
                              type="number"
                              required
                              min="0"
                              step="1"
                              value={editForm.seatsAvailable}
                              onChange={(e) =>
                                handleEditChange(
                                  'seatsAvailable',
                                  e.target.value,
                                )
                              }
                              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none transition"
                            />
                          </div>
                        </div>

                        <div className="flex gap-2">
                          <button
                            type="submit"
                            disabled={editLoading}
                            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition"
                          >
                            {editLoading ? 'Saving…' : 'Save Changes'}
                          </button>
                          <button
                            type="button"
                            onClick={cancelEditing}
                            className="rounded-lg bg-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-300 transition"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    ) : (
                      /* Event display row */
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                        <div className="flex-1 min-w-0">
                          <h3 className="text-md font-bold text-gray-900 truncate">
                            {event.name}
                          </h3>
                          <p className="text-sm text-gray-600">
                            {event.eventCode} &middot; {event.venue} &middot;{' '}
                            {event.city}
                          </p>
                          <p className="text-sm text-gray-500">
                            {event.category} &middot;{' '}
                            {new Date(event.dateTime).toLocaleDateString()}{' '}
                            &middot; ${Number(event.ticketPrice).toFixed(2)}{' '}
                            &middot; {event.seatsAvailable} seats
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => startEditing(event)}
                            className="rounded-lg bg-indigo-100 px-3 py-1.5 text-sm font-medium text-indigo-700 hover:bg-indigo-200 transition"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingId(event.id)}
                            className="rounded-lg bg-red-100 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-200 transition"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setAddSeatsId(
                                addSeatsId === event.id ? null : event.id,
                              );
                              setAddSeatsCount('');
                              setAddSeatsError('');
                            }}
                            className="rounded-lg bg-green-100 px-3 py-1.5 text-sm font-medium text-green-700 hover:bg-green-200 transition"
                          >
                            Add Seats
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Add Seats inline form */}
                    {addSeatsId === event.id && editingId !== event.id && (
                      <form
                        onSubmit={handleAddSeats}
                        className="mt-3 flex items-end gap-3 pt-3 border-t border-gray-100"
                      >
                        <div className="flex-1 max-w-xs">
                          <label
                            htmlFor={`add-seats-${event.id}`}
                            className="block text-sm font-medium text-gray-700 mb-1"
                          >
                            Number of seats to add
                          </label>
                          <input
                            id={`add-seats-${event.id}`}
                            type="number"
                            required
                            min="1"
                            step="1"
                            value={addSeatsCount}
                            onChange={(e) => setAddSeatsCount(e.target.value)}
                            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none transition"
                            aria-label="Seats to add"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={addSeatsLoading}
                          className="rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-500 disabled:opacity-50 disabled:cursor-not-allowed transition"
                        >
                          {addSeatsLoading ? 'Adding…' : 'Add'}
                        </button>
                        {addSeatsError && (
                          <span className="text-sm text-red-600">
                            {addSeatsError}
                          </span>
                        )}
                      </form>
                    )}

                    {/* Delete confirmation dialog */}
                    {deletingId === event.id && (
                      <div className="mt-3 pt-3 border-t border-gray-100">
                        <p className="text-sm text-gray-700 mb-2">
                          Are you sure you want to delete &ldquo;{event.name}
                          &rdquo;? This action cannot be undone.
                        </p>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleDelete(event.id)}
                            disabled={deleteLoading}
                            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500 disabled:opacity-50 disabled:cursor-not-allowed transition"
                          >
                            {deleteLoading ? 'Deleting…' : 'Yes, Delete'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingId(null)}
                            className="rounded-lg bg-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-300 transition"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
  );
}
