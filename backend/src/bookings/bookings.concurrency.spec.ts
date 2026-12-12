import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException } from '@nestjs/common';
import { BookingsService } from './bookings.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PaymentsService } from '../payments/payments.service.js';

/**
 * Concurrency Test: Parallel Booking Requests
 *
 * Requirement 9.7: When two or more Users attempt to book tickets for the same Event
 * concurrently and the combined ticket count exceeds Seats Available, the System SHALL
 * fulfil the requests that arrive first and reject the remaining requests with a clear
 * error, ensuring Seats Available never drops below zero.
 *
 * The real concurrency guarantee relies on PostgreSQL row-level locking via
 * SELECT … FOR UPDATE inside a transaction.  This unit test validates the
 * service's booking logic by simulating serialised transactions through a
 * mutex-based mock — the same ordering that FOR UPDATE enforces in production.
 *
 * Full integration tests against a live PostgreSQL instance are still required
 * to verify that the actual SQL and lock semantics work under real concurrent load.
 */
describe('BookingsService – Concurrency (Requirement 9.7)', () => {
  let bookingsService: BookingsService;

  const INITIAL_SEATS = 10;
  const TICKETS_PER_REQUEST = 2;
  const PARALLEL_REQUESTS = 10; // 10 × 2 = 20 tickets requested, only 10 available
  const TICKET_PRICE = 25;

  const futureDate = new Date(Date.now() + 86_400_000); // tomorrow
  const eventId = 'event-concurrent-1';

  /** Mutable state that simulates the event row in the database. */
  let currentSeatsAvailable: number;

  const makeEvent = (seats: number) => ({
    id: eventId,
    eventCode: 'CONC-001',
    name: 'Concurrent Test Event',
    venue: 'Test Arena',
    city: 'Test City',
    category: 'CONCERT',
    dateTime: futureDate,
    ticketPrice: TICKET_PRICE,
    seatsAvailable: seats,
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  /**
   * Builds a PrismaService mock whose `$transaction` serialises callbacks
   * through a promise-based mutex.  This replicates the effect of
   * SELECT … FOR UPDATE: concurrent callers queue up and each one sees the
   * state left by the previous caller.
   */
  function buildSerializedPrismaMock() {
    let transactionLock = Promise.resolve();

    return {
      $transaction: vi.fn(async (cb: (tx: any) => Promise<unknown>) => {
        // Queue behind the previous transaction (simulates row-level lock)
        const prevLock = transactionLock;
        let releaseLock!: () => void;
        transactionLock = new Promise<void>((resolve) => {
          releaseLock = resolve;
        });
        await prevLock;

        try {
          const txClient = {
            $queryRaw: vi.fn().mockImplementation(async () => {
              // Returns the event with the CURRENT seat count,
              // just like SELECT … FOR UPDATE would after acquiring the lock.
              return [makeEvent(currentSeatsAvailable)];
            }),
            event: {
              update: vi.fn().mockImplementation(async ({ data }: any) => {
                if (data.seatsAvailable?.decrement) {
                  currentSeatsAvailable -= data.seatsAvailable.decrement;
                }
                return makeEvent(currentSeatsAvailable);
              }),
            },
            booking: {
              create: vi.fn().mockImplementation(async ({ data }: any) => ({
                id: `booking-${Math.random().toString(36).slice(2)}`,
                ...data,
                createdAt: new Date(),
                updatedAt: new Date(),
              })),
            },
          };
          return await cb(txClient);
        } finally {
          releaseLock();
        }
      }),
      // Unused in concurrency tests, but needed to satisfy the PrismaService shape
      booking: { findMany: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
      event: { update: vi.fn() },
    };
  }

  beforeEach(async () => {
    currentSeatsAvailable = INITIAL_SEATS;

    const prisma = buildSerializedPrismaMock();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BookingsService,
        { provide: PrismaService, useValue: prisma },
        {
          provide: PaymentsService,
          useValue: {
            createCheckoutSession: vi.fn().mockResolvedValue('https://checkout.stripe.com/mock'),
          },
        },
      ],
    }).compile();

    bookingsService = module.get<BookingsService>(BookingsService);
  });

  // ----------------------------------------------------------------
  // Core concurrency scenario
  // ----------------------------------------------------------------
  it('should never oversell: parallel bookings that exceed capacity result in some confirmed and some rejected', async () => {
    const userIds = Array.from(
      { length: PARALLEL_REQUESTS },
      (_, i) => `user-parallel-${i}`,
    );

    const results = await Promise.allSettled(
      userIds.map((userId) =>
        bookingsService.bookTickets(eventId, userId, TICKETS_PER_REQUEST),
      ),
    );

    const successes = results.filter((r) => r.status === 'fulfilled');
    const failures = results.filter((r) => r.status === 'rejected');

    // With 10 seats and 2 tickets per request, exactly 5 should succeed
    expect(successes.length).toBeGreaterThan(0);
    expect(failures.length).toBeGreaterThan(0);

    // Every failure must be a ConflictException ("Not enough seats available")
    for (const failure of failures) {
      expect((failure as PromiseRejectedResult).reason).toBeInstanceOf(
        ConflictException,
      );
    }

    // Total tickets across all successful bookings must not exceed the original seat count
    const totalBooked = successes.length * TICKETS_PER_REQUEST;
    expect(totalBooked).toBeLessThanOrEqual(INITIAL_SEATS);
  });

  // ----------------------------------------------------------------
  // Seats available invariant
  // ----------------------------------------------------------------
  it('seatsAvailable must be >= 0 after all concurrent requests complete', async () => {
    const userIds = Array.from(
      { length: PARALLEL_REQUESTS },
      (_, i) => `user-seats-${i}`,
    );

    await Promise.allSettled(
      userIds.map((userId) =>
        bookingsService.bookTickets(eventId, userId, TICKETS_PER_REQUEST),
      ),
    );

    expect(currentSeatsAvailable).toBeGreaterThanOrEqual(0);
  });

  // ----------------------------------------------------------------
  // Seat accounting invariant
  // ----------------------------------------------------------------
  it('seatsAvailable + total booked tickets must equal the original seat count', async () => {
    const userIds = Array.from(
      { length: PARALLEL_REQUESTS },
      (_, i) => `user-inv-${i}`,
    );

    const results = await Promise.allSettled(
      userIds.map((userId) =>
        bookingsService.bookTickets(eventId, userId, TICKETS_PER_REQUEST),
      ),
    );

    const successes = results.filter((r) => r.status === 'fulfilled');
    const totalBooked = successes.length * TICKETS_PER_REQUEST;

    expect(currentSeatsAvailable + totalBooked).toBe(INITIAL_SEATS);
  });

  // ----------------------------------------------------------------
  // Exact capacity scenario
  // ----------------------------------------------------------------
  it('when total requested tickets exactly equal available seats, all requests should succeed', async () => {
    // 10 users, 1 ticket each, 10 seats → all should succeed
    const userIds = Array.from(
      { length: INITIAL_SEATS },
      (_, i) => `user-exact-${i}`,
    );

    const results = await Promise.allSettled(
      userIds.map((userId) =>
        bookingsService.bookTickets(eventId, userId, 1),
      ),
    );

    const successes = results.filter((r) => r.status === 'fulfilled');
    expect(successes.length).toBe(INITIAL_SEATS);
    expect(currentSeatsAvailable).toBe(0);
  });

  // ----------------------------------------------------------------
  // Stress: many more requests than seats
  // ----------------------------------------------------------------
  it('should handle many more requests than available seats without overselling', async () => {
    // 50 requests for 1 ticket each, only 10 seats
    const userIds = Array.from({ length: 50 }, (_, i) => `user-stress-${i}`);

    const results = await Promise.allSettled(
      userIds.map((userId) =>
        bookingsService.bookTickets(eventId, userId, 1),
      ),
    );

    const successes = results.filter((r) => r.status === 'fulfilled');
    const failures = results.filter((r) => r.status === 'rejected');

    expect(successes.length).toBe(INITIAL_SEATS);
    expect(failures.length).toBe(50 - INITIAL_SEATS);
    expect(currentSeatsAvailable).toBe(0);
  });
});
