import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import AdminPage from '../AdminPage';

// --- Mocks ---

const mockGet = vi.fn();
const mockPost = vi.fn();
const mockPut = vi.fn();
const mockDelete = vi.fn();

vi.mock('../../api/client', () => ({
  default: {
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
    put: (...args: unknown[]) => mockPut(...args),
    delete: (...args: unknown[]) => mockDelete(...args),
  },
}));

// Default: admin user
let mockIsAdmin = true;

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 'u1',
      email: 'admin@test.com',
      name: 'Admin',
      role: mockIsAdmin ? 'ADMIN' : 'USER',
      preferredCity: null,
    },
    token: 'fake-jwt',
    isAuthenticated: true,
    isAdmin: mockIsAdmin,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    updatePreferredCity: vi.fn(),
  }),
}));

// --- Helpers ---

const futureDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

function makeEvent(overrides: Record<string, unknown> = {}) {
  return {
    id: 'e1',
    eventCode: 'EVT001',
    name: 'Rock Concert',
    venue: 'Main Arena',
    city: 'Mumbai',
    category: 'CONCERT',
    dateTime: futureDate,
    ticketPrice: 25,
    seatsAvailable: 100,
    ...overrides,
  };
}

function renderPage() {
  return render(
    <MemoryRouter>
      <AdminPage />
    </MemoryRouter>,
  );
}

// --- Tests ---

describe('AdminPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsAdmin = true;
  });

  describe('Access control', () => {
    it('shows Access Denied for non-admin users', () => {
      mockIsAdmin = false;
      renderPage();

      expect(screen.getByText('Access Denied')).toBeInTheDocument();
      expect(
        screen.queryByText('Create New Event'),
      ).not.toBeInTheDocument();
    });

    it('renders admin content for admin users', () => {
      renderPage();

      expect(screen.queryByText('Access Denied')).not.toBeInTheDocument();
      expect(screen.getByText('Create New Event')).toBeInTheDocument();
    });
  });

  describe('Create Event form', () => {
    it('renders all form fields with labels', () => {
      renderPage();

      expect(screen.getByLabelText(/event code/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/^name$/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/venue/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/city/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/category/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/date & time/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/ticket price/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/seats available/i)).toBeInTheDocument();
    });

    function getSubmitButton() {
      return screen.getAllByRole('button', { name: /create event/i }).find(
        (btn) => btn.getAttribute('type') === 'submit',
      )!;
    }

    it('submits create form and shows success message', async () => {
      mockPost.mockResolvedValueOnce({ data: makeEvent() });
      const user = userEvent.setup();

      renderPage();

      await user.type(screen.getByLabelText(/event code/i), 'EVT001');
      await user.type(screen.getByLabelText(/^name$/i), 'Rock Concert');
      await user.type(screen.getByLabelText(/venue/i), 'Main Arena');
      await user.type(screen.getByLabelText(/city/i), 'Mumbai');
      await user.selectOptions(screen.getByLabelText(/category/i), 'CONCERT');
      await user.type(
        screen.getByLabelText(/date & time/i),
        '2026-12-25T18:00',
      );
      await user.type(screen.getByLabelText(/ticket price/i), '25');
      await user.type(screen.getByLabelText(/seats available/i), '100');

      await user.click(getSubmitButton());

      expect(
        await screen.findByText('Event created successfully!'),
      ).toBeInTheDocument();
      expect(mockPost).toHaveBeenCalledWith('/api/events', expect.objectContaining({
        eventCode: 'EVT001',
        name: 'Rock Concert',
      }));
    });

    it('shows error message on create failure', async () => {
      mockPost.mockRejectedValueOnce({
        response: { data: { error: 'Event code already exists' } },
      });
      const user = userEvent.setup();

      renderPage();

      await user.type(screen.getByLabelText(/event code/i), 'EVT001');
      await user.type(screen.getByLabelText(/^name$/i), 'Rock Concert');
      await user.type(screen.getByLabelText(/venue/i), 'Main Arena');
      await user.type(screen.getByLabelText(/city/i), 'Mumbai');
      await user.selectOptions(screen.getByLabelText(/category/i), 'CONCERT');
      await user.type(
        screen.getByLabelText(/date & time/i),
        '2026-12-25T18:00',
      );
      await user.type(screen.getByLabelText(/ticket price/i), '25');
      await user.type(screen.getByLabelText(/seats available/i), '100');

      await user.click(getSubmitButton());

      expect(
        await screen.findByText('Event code already exists'),
      ).toBeInTheDocument();
    });
  });

  describe('Manage Events - Delete', () => {
    it('shows delete confirmation dialog and calls API on confirm', async () => {
      const events = [makeEvent({ id: 'e1', name: 'Rock Concert' })];
      mockGet.mockResolvedValueOnce({ data: events });
      // After delete, refresh list returns empty
      mockDelete.mockResolvedValueOnce({ data: {} });
      mockGet.mockResolvedValueOnce({ data: [] });

      const user = userEvent.setup();
      renderPage();

      // Switch to manage tab
      await user.click(screen.getByRole('button', { name: /manage events/i }));

      // Wait for events to load
      expect(await screen.findByText('Rock Concert')).toBeInTheDocument();

      // Click delete
      await user.click(screen.getByRole('button', { name: /^delete$/i }));

      // Confirmation dialog should appear
      expect(screen.getByText(/are you sure you want to delete/i)).toBeInTheDocument();

      // Confirm deletion
      await user.click(screen.getByRole('button', { name: /yes, delete/i }));

      expect(mockDelete).toHaveBeenCalledWith('/api/events/e1');
    });

    it('cancels delete when cancel button is clicked', async () => {
      const events = [makeEvent({ id: 'e1', name: 'Rock Concert' })];
      mockGet.mockResolvedValueOnce({ data: events });

      const user = userEvent.setup();
      renderPage();

      await user.click(screen.getByRole('button', { name: /manage events/i }));
      expect(await screen.findByText('Rock Concert')).toBeInTheDocument();

      // Click delete, then cancel
      await user.click(screen.getByRole('button', { name: /^delete$/i }));
      expect(screen.getByText(/are you sure/i)).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /^cancel$/i }));
      expect(screen.queryByText(/are you sure/i)).not.toBeInTheDocument();
    });
  });

  describe('Manage Events - Add Seats', () => {
    it('opens add seats form and submits successfully', async () => {
      const events = [makeEvent({ id: 'e1', seatsAvailable: 100 })];
      mockGet.mockResolvedValueOnce({ data: events });
      mockPost.mockResolvedValueOnce({
        data: makeEvent({ seatsAvailable: 150 }),
      });
      // Refresh after adding seats
      mockGet.mockResolvedValueOnce({
        data: [makeEvent({ id: 'e1', seatsAvailable: 150 })],
      });

      const user = userEvent.setup();
      renderPage();

      await user.click(screen.getByRole('button', { name: /manage events/i }));
      expect(await screen.findByText('Rock Concert')).toBeInTheDocument();

      // Click add seats
      await user.click(screen.getByRole('button', { name: /add seats/i }));

      // Fill in seat count
      const seatsInput = screen.getByLabelText(/seats to add/i);
      await user.type(seatsInput, '50');

      // Submit
      await user.click(screen.getByRole('button', { name: /^add$/i }));

      expect(mockPost).toHaveBeenCalledWith(
        '/api/events/e1/add-seats',
        { seats: 50 },
      );
    });
  });

  describe('Tabs navigation', () => {
    it('switches between Create Event and Manage Events tabs', async () => {
      mockGet.mockResolvedValueOnce({ data: [] });
      const user = userEvent.setup();

      renderPage();

      const tabs = screen.getByRole('navigation', { name: /tabs/i });

      // Create tab is active by default
      expect(screen.getByText('Create New Event')).toBeInTheDocument();

      // Switch to Manage
      await user.click(
        within(tabs).getByRole('button', { name: /manage events/i }),
      );
      expect(screen.queryByText('Create New Event')).not.toBeInTheDocument();

      // Switch back to Create
      await user.click(
        within(tabs).getByRole('button', { name: /create event/i }),
      );
      expect(screen.getByText('Create New Event')).toBeInTheDocument();
    });
  });
});
