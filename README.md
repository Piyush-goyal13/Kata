# Event Ticket Booking System

A full-stack event ticket booking platform built with NestJS and React. Users can browse events, book tickets with Stripe-powered payments, and manage their reservations. Admins can create and manage events through a dedicated dashboard.

## Tech Stack

| Layer        | Technology                              |
|--------------|-----------------------------------------|
| Backend      | NestJS (TypeScript), Passport JWT       |
| Frontend     | React 19, Vite, Tailwind CSS v4         |
| Database     | PostgreSQL with Prisma ORM              |
| Payments     | Razorpay Checkout + Webhooks          |
| Background   | Bull + Redis (seat-hold expiry)         |
| Testing      | Vitest, fast-check (property-based)     |

## Features

- **User Authentication** — Register, login, JWT-based session management
- **Event Browsing** — View upcoming events with search and multi-filter support (name, venue, city, category, date range, price range)
- **Location-Based Suggestions** — Set a preferred city to see relevant events first
- **Ticket Booking** — Book tickets with real-time seat availability, concurrent-safe via PostgreSQL row-level locking (`SELECT ... FOR UPDATE`)
- **Stripe Payments** — Redirect-based Checkout Sessions with webhook-driven confirmation
- **Seat Hold Mechanism** — 10-minute hold on pending bookings; expired holds auto-release seats via Bull queue
- **Booking Management** — View bookings, cancel confirmed/pending bookings, pay-now for pending ones
- **Admin Dashboard** — Create, update, delete events; add seats to existing events
- **Responsive Design** — Mobile-first layout with shared navigation bar
- **Role-Based Access Control** — Admin-only endpoints protected by JWT role claims

## Project Structure

```
kata/
├── backend/                    # NestJS API server
│   ├── prisma/                 # Prisma schema and migrations
│   │   └── schema.prisma
│   ├── src/
│   │   ├── auth/               # Authentication (register, login, JWT, guards)
│   │   ├── events/             # Event CRUD, search, dashboard
│   │   ├── bookings/           # Ticket booking, cancellation, concurrency
│   │   ├── payments/           # Stripe Checkout + webhook handling
│   │   ├── hold-expiry/        # Bull queue processor for expired holds
│   │   ├── prisma/             # PrismaService (global module)
│   │   └── main.ts
│   └── vitest.config.ts
├── frontend/                   # React SPA
│   ├── src/
│   │   ├── pages/              # Login, Register, Dashboard, MyBookings, Admin
│   │   ├── components/         # Navbar, EventCard, BookingModal, ProtectedRoute
│   │   ├── contexts/           # AuthContext (JWT + user state)
│   │   └── api/                # Axios client with JWT interceptor
│   └── vite.config.ts
├── prompts/                    # AI chat history exports
└── README.md
```

## Setup Instructions

### Prerequisites

- **Node.js** >= 18
- **PostgreSQL** running locally (default port 5432)
- **Redis** running locally (default port 6379)
- **Razorpay account** (optional) — for real payments. Without it, the app uses simulated payments that auto-confirm bookings.

### Backend Setup

```bash
cd backend

# Install dependencies
npm install

# Configure environment variables
cp .env.example .env
# Edit .env with your PostgreSQL connection string and JWT secret
# For real payments, add your Razorpay test keys (see Payment Setup below)

# Run database migration
npx prisma migrate dev

# Seed the admin user
npm run seed
# Creates: admin@eventbooking.com / admin123 (role: ADMIN)

# Start the development server (port 3000)
npm run start:dev
```

### Payment Setup (Razorpay)

The app works in two modes:

**Simulated mode (default)** — No Razorpay keys needed. Bookings are auto-confirmed instantly. Good for quick testing.

**Real Razorpay mode** — Add your test keys to `backend/.env`:

```bash
RAZORPAY_KEY_ID=rzp_test_xxxxxxxxxxxxxxx
RAZORPAY_KEY_SECRET=xxxxxxxxxxxxxxxxxxxxxxx
```

To get test keys:
1. Create a free account at [razorpay.com](https://razorpay.com)
2. Go to Settings → API Keys → Generate Test Key
3. Copy the Key ID and Key Secret to your `.env`

With real keys, users see the Razorpay checkout popup, can pay with test cards (e.g., `4111 1111 1111 1111`), and the booking confirms after signature verification.

### Frontend Setup

```bash
cd frontend

# Install dependencies
npm install

# Start the dev server (port 5173)
npm run dev
```

### Default Accounts

| Role  | Email                    | Password  |
|-------|--------------------------|-----------|
| Admin | admin@eventbooking.com   | admin123  |

Regular users can register through the `/register` page.

The frontend expects the backend at `http://localhost:3000`. Set `VITE_API_URL` in a `.env` file if your backend runs elsewhere.

## API Endpoints

### Authentication

| Method | Endpoint               | Auth | Description              |
|--------|------------------------|------|--------------------------|
| POST   | `/api/auth/register`   | No   | Register a new user      |
| POST   | `/api/auth/login`      | No   | Login and receive JWT    |
| PATCH  | `/api/auth/profile`    | JWT  | Update preferred city    |

### Events

| Method | Endpoint                     | Auth      | Description                      |
|--------|------------------------------|-----------|----------------------------------|
| GET    | `/api/events`                | JWT       | List all upcoming events         |
| GET    | `/api/events/dashboard`      | JWT       | Dashboard events (city-priority) |
| GET    | `/api/events/search`         | JWT       | Search events with filters       |
| POST   | `/api/events`                | JWT+Admin | Create a new event               |
| PUT    | `/api/events/:id`            | JWT+Admin | Update an event                  |
| DELETE | `/api/events/:id`            | JWT+Admin | Delete an event                  |
| POST   | `/api/events/:id/add-seats`  | JWT+Admin | Add seats to an event            |

### Bookings

| Method | Endpoint                     | Auth | Description                      |
|--------|------------------------------|------|----------------------------------|
| POST   | `/api/events/:id/book`       | JWT  | Book tickets for an event        |
| GET    | `/api/bookings/me`           | JWT  | View current user's bookings     |
| POST   | `/api/bookings/:id/cancel`   | JWT  | Cancel a booking                 |

### Payments

| Method | Endpoint                | Auth              | Description                       |
|--------|-------------------------|-------------------|-----------------------------------|
| POST   | `/api/payments/verify`  | JWT               | Verify Razorpay payment signature |
| POST   | `/api/payments/webhook` | Razorpay signature | Handle Razorpay payment webhooks  |

## Running Tests

### Backend

```bash
cd backend
npm test          # Run all unit tests
npm run test:e2e  # Run end-to-end tests (requires running DB)
```

### Frontend

```bash
cd frontend
npm test          # Run all component and unit tests
```

## My AI Usage

### Tools Used

- **Kiro** — an AI-powered IDE that integrates spec-driven development with implementation assistance

### How It Was Used

- **Spec generation** — Requirements, design docs, and implementation task plans were authored collaboratively with Kiro's spec workflow. Each feature started with acceptance criteria and technical design before any code was written.
- **TDD test writing** — Tests were written first following Red-Green-Refactor. Kiro helped generate test scaffolds targeting specific acceptance criteria, including property-based tests with fast-check for seat inventory invariants and price calculations.
- **Implementation** — Code was implemented task-by-task against the spec. Kiro translated requirements into NestJS modules, React pages, Prisma models, and Stripe integrations while following the project's established patterns.


### Reflection

Using an AI-powered IDE like Kiro significantly accelerated development by reducing the boilerplate overhead of a full-stack project — authentication guards, Prisma schemas, controller wiring, and Tailwind layouts were generated quickly and correctly. The spec-driven workflow kept the project organized: every piece of code traces back to a numbered requirement, which made it easy to verify completeness. TDD remained central — the AI generated tests first, and the implementation followed, so regressions were caught early. The biggest win was maintaining consistency across 14+ implementation phases without losing track of the design decisions made earlier. AI didn't replace thinking about architecture; it freed up time to focus on the interesting problems like concurrency-safe booking and seat-hold expiry, rather than wiring boilerplate.
