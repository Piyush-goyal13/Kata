import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import * as bcrypt from 'bcrypt';
import {
  createMockPrismaService,
  createMockPaymentsService,
  createTestApp,
} from './helpers/create-test-app.js';
import { HoldExpiryProcessor } from '../src/hold-expiry/hold-expiry.processor.js';

describe('Cancellation and Expiry Flow (e2e)', () => {
  let app: INestApplication;
  let mockPrisma: ReturnType<typeof createMockPrismaService>;
  let mockPayments: ReturnType<typeof createMockPaymentsService>;

  beforeAll(async () => {
    mockPrisma = createMockPrismaService();
    mockPayments = createMockPaymentsService();
    app = await createTestApp(mockPrisma, mockPayments);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    // Clear mock store between tests for isolation
    mockPrisma._store.users.clear();
    mockPrisma._store.events.clear();
    mockPrisma._store.bookings.clear();
  });

  /** Helper: seed a user with hashed password and login to get a JWT */
  async function seedUserAndLogin(
    email: string,
    password: string,
    name: string,
    role: string = 'USER',
  ): Promise<{ userId: string; token: string }> {
    const hashedPassword = await bcrypt.hash(password, 10);
    const userId = randomUUID();
    mockPrisma._store.users.set(userId, {
      id: userId,
      email,
      password: hashedPassword,
      name,
      role,
      preferredCity: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const loginRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password });

    return { userId, token: loginRes.body.accessToken };
  }

  /** Helper: seed a future event in the mock store */
  function seedEvent(overrides: Record<string, any> = {}): string {
    const eventId = randomUUID();
    mockPrisma._store.events.set(eventId, {
      id: eventId,
      eventCode: `EVT-${eventId.slice(0, 6)}`,
      name: 'Test Event',
      venue: 'Test Venue',
      city: 'Test City',
      category: 'CONCERT',
      dateTime: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      ticketPrice: 50,
      seatsAvailable: 100,
      createdAt: new Date(),
      updatedAt: new Date(),
      ...overrides,
    });
    return eventId;
  }

  it('should cancel a booking before the event and restore seats', async () => {
    const { token } = await seedUserAndLogin('bob@test.com', 'pass1234', 'Bob');
    const eventId = seedEvent({ seatsAvailable: 50 });

    // Book 3 tickets
    const bookRes = await request(app.getHttpServer())
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${token}`)
      .send({ tickets: 3 });

    expect(bookRes.status).toBe(201);
    const bookingId = bookRes.body.booking.id;

    // Verify seats decremented to 47
    expect(mockPrisma._store.events.get(eventId).seatsAvailable).toBe(47);

    // Cancel the booking
    const cancelRes = await request(app.getHttpServer())
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${token}`);

    expect(cancelRes.status).toBe(201);
    expect(cancelRes.body.status).toBe('CANCELLED');

    // Verify seats restored to 50
    expect(mockPrisma._store.events.get(eventId).seatsAvailable).toBe(50);

    // Verify booking appears as cancelled in my bookings
    const myBookingsRes = await request(app.getHttpServer())
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${token}`);

    expect(myBookingsRes.status).toBe(200);
    expect(myBookingsRes.body[0].status).toBe('CANCELLED');
  });

  it('should return 403 when trying to cancel another user\'s booking', async () => {
    const { token: aliceToken } = await seedUserAndLogin(
      'alice@test.com', 'pass1234', 'Alice',
    );
    const { token: bobToken, userId: bobId } = await seedUserAndLogin(
      'bob2@test.com', 'pass1234', 'Bob',
    );

    const eventId = seedEvent();

    // Bob books tickets
    const bookRes = await request(app.getHttpServer())
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${bobToken}`)
      .send({ tickets: 1 });

    expect(bookRes.status).toBe(201);
    const bookingId = bookRes.body.booking.id;

    // Alice tries to cancel Bob's booking
    const cancelRes = await request(app.getHttpServer())
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${aliceToken}`);

    expect(cancelRes.status).toBe(403);
  });

  it('should return 409 when cancelling an already cancelled booking', async () => {
    const { token } = await seedUserAndLogin('carol@test.com', 'pass1234', 'Carol');
    const eventId = seedEvent();

    // Book and cancel
    const bookRes = await request(app.getHttpServer())
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${token}`)
      .send({ tickets: 2 });

    const bookingId = bookRes.body.booking.id;

    await request(app.getHttpServer())
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${token}`);

    // Try to cancel again
    const secondCancelRes = await request(app.getHttpServer())
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${token}`);

    expect(secondCancelRes.status).toBe(409);
  });

  it('should mark expired pending bookings as expired and restore seats via hold expiry processor', async () => {
    const { token, userId } = await seedUserAndLogin(
      'dave@test.com', 'pass1234', 'Dave',
    );
    const eventId = seedEvent({ seatsAvailable: 80 });

    // Book tickets
    const bookRes = await request(app.getHttpServer())
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${token}`)
      .send({ tickets: 5 });

    expect(bookRes.status).toBe(201);
    const bookingId = bookRes.body.booking.id;

    // Verify seats decremented
    expect(mockPrisma._store.events.get(eventId).seatsAvailable).toBe(75);

    // Simulate hold expiry by setting holdExpiresAt to the past
    const booking = mockPrisma._store.bookings.get(bookingId);
    booking.holdExpiresAt = new Date(Date.now() - 60_000); // 1 minute ago

    // Run the hold expiry processor directly
    const processor = new HoldExpiryProcessor(mockPrisma);
    await processor.handleExpiry({} as any);

    // Verify booking is now EXPIRED
    const expiredBooking = mockPrisma._store.bookings.get(bookingId);
    expect(expiredBooking.status).toBe('EXPIRED');

    // Verify seats restored to 80
    expect(mockPrisma._store.events.get(eventId).seatsAvailable).toBe(80);

    // Verify via API that booking shows as expired
    const myBookingsRes = await request(app.getHttpServer())
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${token}`);

    expect(myBookingsRes.status).toBe(200);
    expect(myBookingsRes.body[0].status).toBe('EXPIRED');
  });
});
