import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import MyBookingsPage from '../MyBookingsPage';

// --- Mocks ---

const mockGet = vi.fn();
const mockPost = vi.fn();

vi.mock('../../api/client', () => ({
  default: {
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
  },
}));

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'u1', email: 'user@test.com', name: 'Test', role: 'USER', preferredCity: null },
    token: 'fake-jwt',
    isAuthenticated: true,
    isAdmin: false,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    updatePreferredCity: vi.fn(),
  }),
}));

// --- Helpers ---

const futureDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
const pastDate = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
const holdExpires = new Date(Date.now() + 5 * 60 * 1000).toISOString(); // 5 min from now

function makeBooking(overrides: Record<string, unknown> = {}) {
  return {
    id: 'b1',
    tickets: 2,
    totalPrice: 50,
    status: 'CONFIRMED',
    holdExpiresAt: holdExpires,
    createdAt: new Date().toISOString(),
    event: {
      id: 'e1',
      name: 'Rock Concert',
      venue: 'Main Arena',
      city: 'Mumbai',
      dateTime: futureDate,
      ticketPrice: 25,
    },
    ...overrides,
  };
}

function renderPage() {
  return render(
    <MemoryRouter>
      <MyBookingsPage />
    </MemoryRouter>,
  );
}

// --- Tests ---

describe('MyBookingsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders booking list with correct status badges', async () => {
    const bookings = [
      makeBooking({ id: 'b1', status: 'CONFIRMED', event: { id: 'e1', name: 'Rock Concert', venue: 'Main Arena', city: 'Mumbai', dateTime: futureDate, ticketPrice: 25 } }),
      makeBooking({ id: 'b2', status: 'PENDING', event: { id: 'e2', name: 'Jazz Night', venue: 'Blue Note', city: 'Delhi', dateTime: futureDate, ticketPrice: 30 } }),
      makeBooking({ id: 'b3', status: 'CANCELLED', event: { id: 'e3', name: 'Comedy Show', venue: 'Laugh Club', city: 'Pune', dateTime: futureDate, ticketPrice: 15 } }),
      makeBooking({ id: 'b4', status: 'EXPIRED', event: { id: 'e4', name: 'Tech Talk', venue: 'Convention Center', city: 'Bangalore', dateTime: futureDate, ticketPrice: 20 } }),
    ];
    mockGet.mockResolvedValueOnce({ data: bookings });

    renderPage();

    // Wait for loading to finish
    expect(await screen.findByText('Rock Concert')).toBeInTheDocument();

    // Check status badges
    expect(within(screen.getByTestId('status-badge-b1')).getByText('Confirmed')).toBeInTheDocument();
    expect(within(screen.getByTestId('status-badge-b2')).getByText('Pending')).toBeInTheDocument();
    expect(within(screen.getByTestId('status-badge-b3')).getByText('Cancelled')).toBeInTheDocument();
    expect(within(screen.getByTestId('status-badge-b4')).getByText('Expired')).toBeInTheDocument();
  });

  it('shows Cancel button on confirmed bookings (future event)', async () => {
    mockGet.mockResolvedValueOnce({
      data: [makeBooking({ id: 'b1', status: 'CONFIRMED' })],
    });

    renderPage();

    expect(await screen.findByRole('button', { name: /cancel booking/i })).toBeInTheDocument();
  });

  it('shows Pay Now and Cancel buttons on pending bookings', async () => {
    mockGet.mockResolvedValueOnce({
      data: [makeBooking({ id: 'b1', status: 'PENDING' })],
    });

    renderPage();

    expect(await screen.findByRole('button', { name: /pay now/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /cancel/i })).toBeInTheDocument();
  });

  it('shows no action buttons on cancelled bookings', async () => {
    mockGet.mockResolvedValueOnce({
      data: [makeBooking({ id: 'b1', status: 'CANCELLED' })],
    });

    renderPage();

    expect(await screen.findByText('Cancelled')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /cancel/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /pay now/i })).not.toBeInTheDocument();
  });

  it('shows no action buttons on expired bookings', async () => {
    mockGet.mockResolvedValueOnce({
      data: [makeBooking({ id: 'b1', status: 'EXPIRED' })],
    });

    renderPage();

    expect(await screen.findByText('Expired')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /cancel/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /pay now/i })).not.toBeInTheDocument();
  });

  it('cancel calls the API and refreshes the list', async () => {
    // First fetch: confirmed booking
    mockGet.mockResolvedValueOnce({
      data: [makeBooking({ id: 'b1', status: 'CONFIRMED' })],
    });
    // Cancel response
    mockPost.mockResolvedValueOnce({ data: { id: 'b1', status: 'CANCELLED' } });
    // Refreshed list after cancel
    mockGet.mockResolvedValueOnce({
      data: [makeBooking({ id: 'b1', status: 'CANCELLED' })],
    });

    const user = userEvent.setup();
    renderPage();

    // Wait for the booking to load
    const cancelBtn = await screen.findByRole('button', { name: /cancel booking/i });
    await user.click(cancelBtn);

    // Confirmation dialog should appear
    expect(await screen.findByText(/are you sure/i)).toBeInTheDocument();

    // Confirm the cancellation
    await user.click(screen.getByRole('button', { name: /yes, cancel/i }));

    // Verify API was called
    expect(mockPost).toHaveBeenCalledWith('/api/bookings/b1/cancel');

    // Verify the list was refreshed (second GET call)
    expect(mockGet).toHaveBeenCalledTimes(2);

    // After refresh, the booking should show as cancelled
    expect(await screen.findByText('Cancelled')).toBeInTheDocument();
  });

  it('shows empty state with link to dashboard when no bookings', async () => {
    mockGet.mockResolvedValueOnce({ data: [] });

    renderPage();

    expect(await screen.findByText(/no bookings yet/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /browse events/i })).toHaveAttribute('href', '/dashboard');
  });

  it('shows countdown timer for pending bookings', async () => {
    mockGet.mockResolvedValueOnce({
      data: [makeBooking({ id: 'b1', status: 'PENDING' })],
    });

    renderPage();

    // The countdown element should be present
    expect(await screen.findByTestId('countdown-b1')).toBeInTheDocument();
    expect(screen.getByText(/hold expires in/i)).toBeInTheDocument();
  });

  it('does not show cancel button on confirmed bookings for past events', async () => {
    mockGet.mockResolvedValueOnce({
      data: [makeBooking({ id: 'b1', status: 'CONFIRMED', event: { id: 'e1', name: 'Past Show', venue: 'Old Hall', city: 'Delhi', dateTime: pastDate, ticketPrice: 25 } })],
    });

    renderPage();

    expect(await screen.findByText('Past Show')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /cancel/i })).not.toBeInTheDocument();
  });
});
