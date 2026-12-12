import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import {
  createMockPrismaService,
  createMockPaymentsService,
  createTestApp,
} from './helpers/create-test-app.js';

describe('Booking Flow (e2e)', () => {
  let app: INestApplication;
  let mockPrisma: ReturnType<typeof createMockPrismaService>;
  let mockPayments: ReturnType<typeof createMockPaymentsService>;

  beforeAll(async () => {
    mockPrisma = createMockPrismaService();
    mockPayments = createMockPaymentsService(mockPrisma._store);
    app = await createTestApp(mockPrisma, mockPayments);
  });

  afterAll(async () => {
    await app.close();
  });

  it('should complete the full booking flow: register → login → browse → book → pay → verify', async () => {
    // --- Step 1: Register a new user ---
    const registerRes = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ email: 'alice@test.com', password: 'password123', name: 'Alice' });

    expect(registerRes.status).toBe(201);
    expect(registerRes.body).toHaveProperty('id');
    expect(registerRes.body.email).toBe('alice@test.com');
    expect(registerRes.body).not.toHaveProperty('password');

    // --- Step 2: Login and get JWT ---
    const loginRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'alice@test.com', password: 'password123' });

    expect(loginRes.status).toBe(201);
    expect(loginRes.body).toHaveProperty('accessToken');
    const token = loginRes.body.accessToken;

    // --- Step 3: Seed an event and browse ---
    const futureDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 1 week from now
    const eventId = randomUUID();
    mockPrisma._store.events.set(eventId, {
      id: eventId,
      eventCode: 'ROCK-2025',
      name: 'Rock Concert',
      venue: 'Madison Square Garden',
      city: 'New York',
      category: 'CONCERT',
      dateTime: futureDate,
      ticketPrice: 75,
      seatsAvailable: 100,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const eventsRes = await request(app.getHttpServer())
      .get('/api/events')
      .set('Authorization', `Bearer ${token}`);

    expect(eventsRes.status).toBe(200);
    expect(eventsRes.body).toBeInstanceOf(Array);
    expect(eventsRes.body.length).toBeGreaterThanOrEqual(1);
    expect(eventsRes.body[0].eventCode).toBe('ROCK-2025');

    // --- Step 4: Book 2 tickets ---
    const bookRes = await request(app.getHttpServer())
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${token}`)
      .send({ tickets: 2 });

    expect(bookRes.status).toBe(201);
    expect(bookRes.body).toHaveProperty('booking');
    expect(bookRes.body).toHaveProperty('paymentUrl');
    expect(bookRes.body.paymentUrl).toBe(
      'https://checkout.stripe.com/test-session',
    );
    expect(bookRes.body.booking.tickets).toBe(2);
    expect(bookRes.body.booking.status).toBe('PENDING');
    expect(bookRes.body.booking.totalPrice).toBe(150); // 75 × 2

    const bookingId = bookRes.body.booking.id;

    // Verify seats were decremented
    const updatedEvent = mockPrisma._store.events.get(eventId);
    expect(updatedEvent.seatsAvailable).toBe(98);

    // --- Step 5: Simulate payment webhook ---
    const webhookRes = await request(app.getHttpServer())
      .post('/api/payments/webhook')
      .set('stripe-signature', 'test-signature')
      .set('Content-Type', 'application/json')
      .send({ type: 'checkout.session.completed' });

    expect(webhookRes.status).toBe(201);

    // Verify mock webhook handler was called and booking is confirmed
    expect(mockPayments.handleWebhook).toHaveBeenCalled();
    const confirmedBooking = mockPrisma._store.bookings.get(bookingId);
    expect(confirmedBooking.status).toBe('CONFIRMED');

    // --- Step 6: View bookings and verify confirmed ---
    const myBookingsRes = await request(app.getHttpServer())
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${token}`);

    expect(myBookingsRes.status).toBe(200);
    expect(myBookingsRes.body).toBeInstanceOf(Array);
    expect(myBookingsRes.body.length).toBe(1);
    expect(myBookingsRes.body[0].status).toBe('CONFIRMED');
    expect(myBookingsRes.body[0].tickets).toBe(2);
    expect(myBookingsRes.body[0].event).toBeDefined();
    expect(myBookingsRes.body[0].event.name).toBe('Rock Concert');
  });

  it('should return 401 when accessing protected endpoints without JWT', async () => {
    const res = await request(app.getHttpServer()).get('/api/events');
    expect(res.status).toBe(401);
  });

  it('should reject booking with invalid ticket count', async () => {
    // Login to get a token
    const loginRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'alice@test.com', password: 'password123' });
    const token = loginRes.body.accessToken;

    // Seed an event
    const eventId = randomUUID();
    mockPrisma._store.events.set(eventId, {
      id: eventId,
      eventCode: 'JAZZ-2025',
      name: 'Jazz Night',
      venue: 'Blue Note',
      city: 'New York',
      category: 'CONCERT',
      dateTime: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      ticketPrice: 50,
      seatsAvailable: 20,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    // Try booking 0 tickets
    const res = await request(app.getHttpServer())
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${token}`)
      .send({ tickets: 0 });

    expect(res.status).toBe(400);
  });
});
