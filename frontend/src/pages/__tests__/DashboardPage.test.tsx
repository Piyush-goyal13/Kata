import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import DashboardPage from '../DashboardPage';

// --- Mock data ---

const futureDate = new Date(Date.now() + 86_400_000 * 30).toISOString();
const pastDate = new Date(Date.now() - 86_400_000).toISOString();

const mockEvents = [
  {
    id: '1',
    eventCode: 'EVT-001',
    name: 'Rock Concert',
    venue: 'Madison Square Garden',
    city: 'New York',
    category: 'CONCERT',
    dateTime: futureDate,
    ticketPrice: 50,
    seatsAvailable: 100,
  },
  {
    id: '2',
    eventCode: 'EVT-002',
    name: 'Tech Conference',
    venue: 'Convention Center',
    city: 'San Francisco',
    category: 'CONFERENCE',
    dateTime: futureDate,
    ticketPrice: 200,
    seatsAvailable: 0,
  },
  {
    id: '3',
    eventCode: 'EVT-003',
    name: 'Football Match',
    venue: 'City Stadium',
    city: 'New York',
    category: 'SPORTS',
    dateTime: pastDate,
    ticketPrice: 30,
    seatsAvailable: 50,
  },
  {
    id: '4',
    eventCode: 'EVT-004',
    name: 'Shakespeare Play',
    venue: 'Broadway Theatre',
    city: 'New York',
    category: 'THEATRE',
    dateTime: futureDate,
    ticketPrice: 80,
    seatsAvailable: 25,
  },
];

// --- Mocks ---

const mockUpdatePreferredCity = vi.fn();
const mockLogout = vi.fn();

let mockUser: {
  id: string;
  email: string;
  name: string;
  role: string;
  preferredCity: string | null;
} = {
  id: 'user-1',
  email: 'test@example.com',
  name: 'Test User',
  role: 'USER',
  preferredCity: null,
};

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: mockUser,
    token: 'fake-jwt',
    isAuthenticated: true,
    isAdmin: false,
    login: vi.fn(),
    register: vi.fn(),
    logout: mockLogout,
    updatePreferredCity: mockUpdatePreferredCity,
  }),
}));

// Mock apiClient
const mockGet = vi.fn();

vi.mock('../../api/client', () => ({
  default: {
    get: (...args: unknown[]) => mockGet(...args),
  },
}));

function renderDashboard() {
  return render(
    <MemoryRouter>
      <DashboardPage />
    </MemoryRouter>,
  );
}

describe('DashboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUser = {
      id: 'user-1',
      email: 'test@example.com',
      name: 'Test User',
      role: 'USER',
      preferredCity: null,
    };
    mockGet.mockResolvedValue({ data: mockEvents });
  });

  it('renders event list from API data', async () => {
    renderDashboard();

    // Wait for events to load
    expect(await screen.findByText('Rock Concert')).toBeInTheDocument();
    expect(screen.getByText('Tech Conference')).toBeInTheDocument();
    expect(screen.getByText('Football Match')).toBeInTheDocument();
    expect(screen.getByText('Shakespeare Play')).toBeInTheDocument();

    // Check dashboard API was called
    expect(mockGet).toHaveBeenCalledWith('/api/events/dashboard', {
      params: {},
    });
  });

  it('shows sold-out event with disabled Book button', async () => {
    renderDashboard();

    // Wait for events to load
    expect(await screen.findByText('Tech Conference')).toBeInTheDocument();

    // Find the Tech Conference card — it has 0 seats
    const conferenceCard = screen.getByText('Tech Conference').closest('div[class*="shadow"]')!;
    const soldOutButton = within(conferenceCard as HTMLElement).getByRole('button', {
      name: /sold out/i,
    });

    expect(soldOutButton).toBeDisabled();
  });

  it('shows past event with disabled Book button', async () => {
    renderDashboard();

    // Wait for events to load
    expect(await screen.findByText('Football Match')).toBeInTheDocument();

    // Find the Football Match card — its date is in the past
    const matchCard = screen.getByText('Football Match').closest('div[class*="shadow"]')!;
    const passedButton = within(matchCard as HTMLElement).getByRole('button', {
      name: /event passed/i,
    });

    expect(passedButton).toBeDisabled();
  });

  it('shows suggested events section when preferred city is set', async () => {
    mockUser = { ...mockUser, preferredCity: 'New York' };

    renderDashboard();

    // Wait for events to load
    expect(await screen.findByText('Rock Concert')).toBeInTheDocument();

    // Should have "Suggested for You" section
    expect(screen.getByText('Suggested for You')).toBeInTheDocument();

    // And "All Events" section for the rest
    expect(screen.getByText('All Events')).toBeInTheDocument();

    // Dashboard API was called with city param
    expect(mockGet).toHaveBeenCalledWith('/api/events/dashboard', {
      params: { city: 'New York' },
    });
  });

  it('calls search API when filters are applied', async () => {
    const searchResults = [mockEvents[0]]; // Only Rock Concert
    mockGet
      .mockResolvedValueOnce({ data: mockEvents }) // Initial dashboard load
      .mockResolvedValueOnce({ data: searchResults }); // Search results

    const user = userEvent.setup();
    renderDashboard();

    // Wait for initial load
    expect(await screen.findByText('Rock Concert')).toBeInTheDocument();

    // Type into search
    const nameInput = screen.getByPlaceholderText('Search by name…');
    await user.type(nameInput, 'Rock');

    // Click search
    await user.click(screen.getByRole('button', { name: /search/i }));

    // Search API called with name param
    expect(mockGet).toHaveBeenCalledWith('/api/events/search', {
      params: { name: 'Rock' },
    });
  });

  it('does not show suggested section when no preferred city', async () => {
    renderDashboard();

    // Wait for events to load
    expect(await screen.findByText('Rock Concert')).toBeInTheDocument();

    // Should not have "Suggested for You"
    expect(screen.queryByText('Suggested for You')).not.toBeInTheDocument();
  });
});
