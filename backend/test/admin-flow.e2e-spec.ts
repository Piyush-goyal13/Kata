import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import * as bcrypt from 'bcrypt';
import {
  createMockPrismaService,
  createMockPaymentsService,
  createTestApp,
} from './helpers/create-test-app.js';

describe('Admin Flow (e2e)', () => {
  let app: INestApplication;
  let mockPrisma: ReturnType<typeof createMockPrismaService>;
  let mockPayments: ReturnType<typeof createMockPaymentsService>;
  let adminToken: string;
  let userToken: string;

  beforeAll(async () => {
    mockPrisma = createMockPrismaService();
    mockPayments = createMockPaymentsService();
    app = await createTestApp(mockPrisma, mockPayments);

    // Seed an admin user with hashed password
    const hashedPassword = await bcrypt.hash('admin123', 10);
    const adminId = randomUUID();
    mockPrisma._store.users.set(adminId, {
      id: adminId,
      email: 'admin@test.com',
      password: hashedPassword,
      name: 'Admin User',
      role: 'ADMIN',
      preferredCity: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    // Login as admin
    const adminLogin = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'admin@test.com', password: 'admin123' });
    adminToken = adminLogin.body.accessToken;

    // Register and login a regular user
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ email: 'user@test.com', password: 'user1234', name: 'Regular User' });

    const userLogin = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'user@test.com', password: 'user1234' });
    userToken = userLogin.body.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  it('should complete the admin event management flow: create → update → add seats → delete', async () => {
    // --- Step 1: Create event ---
    const createRes = await request(app.getHttpServer())
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'CONF-2025',
        name: 'Tech Conference',
        venue: 'Convention Center',
        city: 'San Francisco',
        category: 'CONFERENCE',
        dateTime: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        ticketPrice: 200,
        seatsAvailable: 500,
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body).toHaveProperty('id');
    expect(createRes.body.eventCode).toBe('CONF-2025');
    expect(createRes.body.name).toBe('Tech Conference');
    expect(createRes.body.seatsAvailable).toBe(500);
    const eventId = createRes.body.id;

    // --- Step 2: Update event ---
    const updateRes = await request(app.getHttpServer())
      .put(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Tech Conference 2025',
        ticketPrice: 250,
      });

    expect(updateRes.status).toBe(200);
    expect(updateRes.body.name).toBe('Tech Conference 2025');
    expect(updateRes.body.ticketPrice).toBe(250);

    // --- Step 3: Add seats ---
    const addSeatsRes = await request(app.getHttpServer())
      .post(`/api/events/${eventId}/add-seats`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats: 100 });

    expect(addSeatsRes.status).toBe(201);
    expect(addSeatsRes.body.seatsAvailable).toBe(600);

    // --- Step 4: Delete event ---
    const deleteRes = await request(app.getHttpServer())
      .delete(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(deleteRes.status).toBe(200);
    expect(deleteRes.body.message).toBe('Event deleted successfully');

    // Verify event is removed from the store
    expect(mockPrisma._store.events.has(eventId)).toBe(false);
  });

  it('should return 403 for non-admin users on admin endpoints', async () => {
    // Create event as non-admin
    const createRes = await request(app.getHttpServer())
      .post('/api/events')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        eventCode: 'HACK-2025',
        name: 'Hackathon',
        venue: 'Startup Hub',
        city: 'Austin',
        category: 'CONFERENCE',
        dateTime: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        ticketPrice: 0,
        seatsAvailable: 200,
      });
    expect(createRes.status).toBe(403);

    // Seed an event for update/delete/add-seats tests
    const eventId = randomUUID();
    mockPrisma._store.events.set(eventId, {
      id: eventId,
      eventCode: 'SPORT-2025',
      name: 'Football Match',
      venue: 'Stadium',
      city: 'Dallas',
      category: 'SPORTS',
      dateTime: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
      ticketPrice: 100,
      seatsAvailable: 1000,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    // Update event as non-admin
    const updateRes = await request(app.getHttpServer())
      .put(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ name: 'Updated Name' });
    expect(updateRes.status).toBe(403);

    // Add seats as non-admin
    const addSeatsRes = await request(app.getHttpServer())
      .post(`/api/events/${eventId}/add-seats`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ seats: 50 });
    expect(addSeatsRes.status).toBe(403);

    // Delete event as non-admin
    const deleteRes = await request(app.getHttpServer())
      .delete(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(deleteRes.status).toBe(403);
  });

  it('should return 404 when updating or deleting a non-existent event', async () => {
    const fakeId = randomUUID();

    const updateRes = await request(app.getHttpServer())
      .put(`/api/events/${fakeId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Ghost Event' });
    expect(updateRes.status).toBe(404);

    const deleteRes = await request(app.getHttpServer())
      .delete(`/api/events/${fakeId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(deleteRes.status).toBe(404);
  });

  it('should reject creating an event with duplicate event code', async () => {
    // Create the first event
    await request(app.getHttpServer())
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'DUP-CODE',
        name: 'First Event',
        venue: 'Venue A',
        city: 'LA',
        category: 'CONCERT',
        dateTime: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        ticketPrice: 50,
        seatsAvailable: 100,
      });

    // Try creating another event with the same code
    const res = await request(app.getHttpServer())
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'DUP-CODE',
        name: 'Second Event',
        venue: 'Venue B',
        city: 'LA',
        category: 'CONCERT',
        dateTime: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString(),
        ticketPrice: 60,
        seatsAvailable: 200,
      });

    expect(res.status).toBe(409);
  });
});
