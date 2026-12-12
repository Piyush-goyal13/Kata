import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { BookingsService } from './bookings.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PaymentsService } from '../payments/payments.service.js';

describe('BookingsService', () => {
  let bookingsService: BookingsService;

  // Mock transaction client passed into the $transaction callback
  let txClient: {
    $queryRaw: ReturnType<typeof vi.fn>;
    event: { update: ReturnType<typeof vi.fn> };
    booking: { create: ReturnType<typeof vi.fn> };
  };

  let prisma: {
    $transaction: ReturnType<typeof vi.fn>;
    booking: {
      findMany: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
    event: {
      update: ReturnType<typeof vi.fn>;
    };
  };

  let paymentsService: {
    createCheckoutSession: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    txClient = {
      $queryRaw: vi.fn(),
      event: { update: vi.fn() },
      booking: { create: vi.fn() },
    };

    prisma = {
      $transaction: vi.fn(async (cb: (tx: typeof txClient) => Promise<unknown>) => cb(txClient)),
      booking: {
        findMany: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
      },
      event: {
        update: vi.fn(),
      },
    };

    paymentsService = {
      createCheckoutSession: vi.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BookingsService,
        { provide: PrismaService, useValue: prisma },
        { provide: PaymentsService, useValue: paymentsService },
      ],
    }).compile();

    bookingsService = module.get<BookingsService>(BookingsService);

    vi.clearAllMocks();
    // Restore the $transaction mock after clearAllMocks so it stays usable
    prisma.$transaction.mockImplementation(
      async (cb: (tx: typeof txClient) => Promise<unknown>) => cb(txClient),
    );
  });

  // ----------------------------------------------------------------
  // Helpers
  // ----------------------------------------------------------------
  const futureDate = new Date(Date.now() + 86_400_000); // tomorrow
  const pastDate = new Date(Date.now() - 86_400_000);   // yesterday

  const sampleEvent = (overrides: Record<string, unknown> = {}) => ({
    id: 'event-uuid-1',
    eventCode: 'EVT-001',
    name: 'Summer Concert',
    venue: 'Central Park',
    city: 'New York',
    category: 'CONCERT',
    dateTime: futureDate,
    ticketPrice: 50,
    seatsAvailable: 100,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  });

  const sampleBooking = (overrides: Record<string, unknown> = {}) => ({
    id: 'booking-uuid-1',
    userId: 'user-uuid-1',
    eventId: 'event-uuid-1',
    tickets: 2,
    totalPrice: 100,
    status: 'PENDING',
    stripeSessionId: null,
    holdExpiresAt: new Date(Date.now() + 600_000),
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  });

  // ================================================================
  // Book Tickets
  // Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6
  // ================================================================
  describe('bookTickets', () => {
    const userId = 'user-uuid-1';
    const eventId = 'event-uuid-1';

    it('should create a booking with status PENDING, decrement seatsAvailable, calculate totalPrice, and set holdExpiresAt', async () => {
      const event = sampleEvent({ seatsAvailable: 100, ticketPrice: 50 });
      const expectedBooking = sampleBooking({
        tickets: 2,
        totalPrice: 100,
        status: 'PENDING',
      });
      const paymentUrl = 'https://checkout.stripe.com/session-123';

      txClient.$queryRaw.mockResolvedValue([event]);
      txClient.event.update.mockResolvedValue({ ...event, seatsAvailable: 98 });
      txClient.booking.create.mockResolvedValue(expectedBooking);
      paymentsService.createCheckoutSession.mockResolvedValue(paymentUrl);

      const result = await bookingsService.bookTickets(eventId, userId, 2);

      expect(result).toEqual({ booking: expectedBooking, paymentUrl });

      // Verify seat decrement
      expect(txClient.event.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: eventId },
          data: { seatsAvailable: { decrement: 2 } },
        }),
      );

      // Verify booking creation with correct fields
      expect(txClient.booking.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId,
            eventId,
            tickets: 2,
            totalPrice: 100, // ticketPrice(50) * tickets(2)
            status: 'PENDING',
            holdExpiresAt: expect.any(Date),
          }),
        }),
      );

      // Verify createCheckoutSession was called with the booking and event
      expect(paymentsService.createCheckoutSession).toHaveBeenCalledWith(
        expectedBooking,
        event,
      );
    });

    it('should throw ConflictException when tickets exceed seatsAvailable', async () => {
      const event = sampleEvent({ seatsAvailable: 3 });
      txClient.$queryRaw.mockResolvedValue([event]);

      await expect(
        bookingsService.bookTickets(eventId, userId, 5),
      ).rejects.toThrow(ConflictException);

      expect(txClient.booking.create).not.toHaveBeenCalled();
    });

    it('should throw ConflictException when event date is in the past', async () => {
      const event = sampleEvent({ dateTime: pastDate });
      txClient.$queryRaw.mockResolvedValue([event]);

      await expect(
        bookingsService.bookTickets(eventId, userId, 2),
      ).rejects.toThrow(ConflictException);

      expect(txClient.booking.create).not.toHaveBeenCalled();
    });

    it('should throw BadRequestException when tickets is less than 1', async () => {
      await expect(
        bookingsService.bookTickets(eventId, userId, 0),
      ).rejects.toThrow(BadRequestException);

      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('should throw BadRequestException when tickets is not a whole number', async () => {
      await expect(
        bookingsService.bookTickets(eventId, userId, 2.5),
      ).rejects.toThrow(BadRequestException);

      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
  });

  // ================================================================
  // View User Bookings
  // Requirements: 13.1, 13.2
  // ================================================================
  describe('findUserBookings', () => {
    const userId = 'user-uuid-1';

    it('should return all bookings for a given userId, including event details', async () => {
      const bookings = [
        sampleBooking({ event: sampleEvent() }),
        sampleBooking({
          id: 'booking-uuid-2',
          eventId: 'event-uuid-2',
          event: sampleEvent({ id: 'event-uuid-2', name: 'Jazz Night' }),
        }),
      ];
      prisma.booking.findMany.mockResolvedValue(bookings);

      const result = await bookingsService.findUserBookings(userId);

      expect(result).toEqual(bookings);
      expect(result).toHaveLength(2);
      expect(prisma.booking.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId },
          include: expect.objectContaining({ event: true }),
        }),
      );
    });

    it('should return empty array when user has no bookings', async () => {
      prisma.booking.findMany.mockResolvedValue([]);

      const result = await bookingsService.findUserBookings(userId);

      expect(result).toEqual([]);
      expect(result).toHaveLength(0);
    });
  });

  // ================================================================
  // Cancel Booking
  // Requirements: 14.1, 14.2, 14.3, 14.4, 14.5
  // ================================================================
  describe('cancelBooking', () => {
    const userId = 'user-uuid-1';
    const bookingId = 'booking-uuid-1';

    it('should mark booking as CANCELLED and restore seats to event', async () => {
      const booking = sampleBooking({
        status: 'CONFIRMED',
        tickets: 3,
        event: sampleEvent({ seatsAvailable: 97 }),
      });
      const cancelledBooking = { ...booking, status: 'CANCELLED' };

      prisma.booking.findUnique.mockResolvedValue(booking);
      prisma.booking.update.mockResolvedValue(cancelledBooking);
      prisma.event.update.mockResolvedValue({
        ...booking.event,
        seatsAvailable: 100,
      });

      const result = await bookingsService.cancelBooking(bookingId, userId);

      expect(result.status).toBe('CANCELLED');
      expect(prisma.booking.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: bookingId },
          data: expect.objectContaining({ status: 'CANCELLED' }),
        }),
      );
      expect(prisma.event.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: booking.eventId },
          data: { seatsAvailable: { increment: 3 } },
        }),
      );
    });

    it('should throw ForbiddenException when user tries to cancel another user\'s booking', async () => {
      const booking = sampleBooking({ userId: 'other-user-uuid' });
      prisma.booking.findUnique.mockResolvedValue(booking);

      await expect(
        bookingsService.cancelBooking(bookingId, userId),
      ).rejects.toThrow(ForbiddenException);

      expect(prisma.booking.update).not.toHaveBeenCalled();
    });

    it('should throw ConflictException when event has already passed', async () => {
      const booking = sampleBooking({
        status: 'CONFIRMED',
        event: sampleEvent({ dateTime: pastDate }),
      });
      prisma.booking.findUnique.mockResolvedValue(booking);

      await expect(
        bookingsService.cancelBooking(bookingId, userId),
      ).rejects.toThrow(ConflictException);

      expect(prisma.booking.update).not.toHaveBeenCalled();
    });

    it('should throw ConflictException when booking is already CANCELLED', async () => {
      const booking = sampleBooking({
        status: 'CANCELLED',
        event: sampleEvent(),
      });
      prisma.booking.findUnique.mockResolvedValue(booking);

      await expect(
        bookingsService.cancelBooking(bookingId, userId),
      ).rejects.toThrow(ConflictException);

      expect(prisma.booking.update).not.toHaveBeenCalled();
    });

    it('should throw ConflictException when booking is EXPIRED', async () => {
      const booking = sampleBooking({
        status: 'EXPIRED',
        event: sampleEvent(),
      });
      prisma.booking.findUnique.mockResolvedValue(booking);

      await expect(
        bookingsService.cancelBooking(bookingId, userId),
      ).rejects.toThrow(ConflictException);

      expect(prisma.booking.update).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException when booking does not exist', async () => {
      prisma.booking.findUnique.mockResolvedValue(null);

      await expect(
        bookingsService.cancelBooking('nonexistent-id', userId),
      ).rejects.toThrow(NotFoundException);

      expect(prisma.booking.update).not.toHaveBeenCalled();
    });
  });
});
