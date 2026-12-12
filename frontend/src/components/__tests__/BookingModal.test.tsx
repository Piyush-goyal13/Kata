import { render, screen, within, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import BookingModal from '../BookingModal';
import type { EventData } from '../EventCard';

// --- Mock apiClient ---
const mockPost = vi.fn();
vi.mock('../../api/client', () => ({
  default: { post: (...args: unknown[]) => mockPost(...args) },
}));

const sampleEvent: EventData = {
  id: 'evt-1',
  eventCode: 'ROCK2025',
  name: 'Rock Festival',
  venue: 'Central Park',
  city: 'New York',
  category: 'CONCERT',
  dateTime: new Date(Date.now() + 86400000).toISOString(),
  tiers: [
    { id: 'tier-silver', name: 'SILVER', price: '500', totalSeats: 100, availableSeats: 80 },
    { id: 'tier-gold', name: 'GOLD', price: '1000', totalSeats: 50, availableSeats: 30 },
    { id: 'tier-diamond', name: 'DIAMOND', price: '2000', totalSeats: 20, availableSeats: 10 },
  ],
};

describe('BookingModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Reset location.href so redirect assertions work
    Object.defineProperty(window, 'location', {
      writable: true,
      value: { href: '' },
    });
  });

  it('does not render when isOpen is false', () => {
    render(
      <BookingModal event={sampleEvent} isOpen={false} onClose={vi.fn()} />,
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('renders with event name and ticket input', () => {
    render(
      <BookingModal event={sampleEvent} isOpen={true} onClose={vi.fn()} />,
    );

    expect(screen.getByText('Rock Festival')).toBeInTheDocument();
    expect(screen.getByLabelText(/number of tickets/i)).toBeInTheDocument();
    expect(screen.getByText('Price per ticket')).toBeInTheDocument();
    expect(screen.getByText('100')).toBeInTheDocument(); // seats available
  });

  it('calculates total price when ticket count changes', async () => {
    const user = userEvent.setup();
    render(
      <BookingModal event={sampleEvent} isOpen={true} onClose={vi.fn()} />,
    );

    const input = screen.getByLabelText(/number of tickets/i);
    // Triple-click to select all, then type new value
    await user.tripleClick(input);
    await user.keyboard('3');

    // The total row should show $75.00
    const totalRow = screen.getByText('Total').closest('div')!;
    expect(within(totalRow).getByText(/75\.00/)).toBeInTheDocument();
  });

  it('calls the booking API with correct payload on submit', async () => {
    mockPost.mockResolvedValueOnce({
      data: { bookingId: 'bk-1', paymentUrl: 'https://stripe.com/checkout/123' },
    });
    const user = userEvent.setup();

    render(
      <BookingModal event={sampleEvent} isOpen={true} onClose={vi.fn()} />,
    );

    const input = screen.getByLabelText(/number of tickets/i);
    await user.tripleClick(input);
    await user.keyboard('2');
    await user.click(screen.getByRole('button', { name: /confirm booking/i }));

    expect(mockPost).toHaveBeenCalledWith('/api/events/evt-1/book', {
      tickets: 2,
    });
  });

  it('redirects to payment URL on success', async () => {
    mockPost.mockResolvedValueOnce({
      data: { bookingId: 'bk-1', paymentUrl: 'https://stripe.com/checkout/123' },
    });
    const user = userEvent.setup();

    render(
      <BookingModal event={sampleEvent} isOpen={true} onClose={vi.fn()} />,
    );

    await user.click(screen.getByRole('button', { name: /confirm booking/i }));

    // Wait for the redirect
    await vi.waitFor(() => {
      expect(window.location.href).toBe('https://stripe.com/checkout/123');
    });
  });

  it('displays error on API failure', async () => {
    mockPost.mockRejectedValueOnce({
      response: { data: { error: 'Not enough seats available' } },
    });
    const user = userEvent.setup();

    render(
      <BookingModal event={sampleEvent} isOpen={true} onClose={vi.fn()} />,
    );

    await user.click(screen.getByRole('button', { name: /confirm booking/i }));

    expect(
      await screen.findByText('Not enough seats available'),
    ).toBeInTheDocument();
  });

  it('displays generic error when no message in response', async () => {
    mockPost.mockRejectedValueOnce(new Error('Network error'));
    const user = userEvent.setup();

    render(
      <BookingModal event={sampleEvent} isOpen={true} onClose={vi.fn()} />,
    );

    await user.click(screen.getByRole('button', { name: /confirm booking/i }));

    expect(
      await screen.findByText('Booking failed. Please try again.'),
    ).toBeInTheDocument();
  });

  it('shows loading state during submission', async () => {
    let resolveBooking!: (value: unknown) => void;
    mockPost.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveBooking = resolve;
      }),
    );
    const user = userEvent.setup();

    render(
      <BookingModal event={sampleEvent} isOpen={true} onClose={vi.fn()} />,
    );

    await user.click(screen.getByRole('button', { name: /confirm booking/i }));

    // Button should show loading text and be disabled
    expect(
      screen.getByRole('button', { name: /booking…/i }),
    ).toBeDisabled();

    // Resolve to clean up
    await act(async () => {
      resolveBooking({
        data: { bookingId: 'bk-1', paymentUrl: 'https://stripe.com/checkout' },
      });
    });
  });

  it('calls onClose when cancel button is clicked', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();

    render(
      <BookingModal event={sampleEvent} isOpen={true} onClose={onClose} />,
    );

    await user.click(screen.getByRole('button', { name: /^cancel$/i }));

    expect(onClose).toHaveBeenCalled();
  });
});
