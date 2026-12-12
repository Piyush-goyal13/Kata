import { Test, TestingModule } from '@nestjs/testing';
import { Reflector } from '@nestjs/core';
import { BookingsController } from './bookings.controller.js';
import { BookingsService } from './bookings.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';

describe('BookingsController', () => {
  let controller: BookingsController;
  let bookingsService: {
    bookTickets: ReturnType<typeof vi.fn>;
    findUserBookings: ReturnType<typeof vi.fn>;
    cancelBooking: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    bookingsService = {
      bookTickets: vi.fn(),
      findUserBookings: vi.fn(),
      cancelBooking: vi.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [BookingsController],
      providers: [
        { provide: BookingsService, useValue: bookingsService },
        Reflector,
      ],
    }).compile();

    controller = module.get<BookingsController>(BookingsController);
  });

  // Helper to build a mock request with JWT user payload
  const mockRequest = (overrides: Record<string, unknown> = {}) => ({
    user: { id: 'user-uuid-1', email: 'test@example.com', role: 'USER' },
    ...overrides,
  });

  // Helper to build a sample booking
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

  // ------------------------------------------------------------------
  // Guard metadata checks
  // Requirements: 2.3, 2.4
  // ------------------------------------------------------------------
  describe('Guards', () => {
    it('should have JwtAuthGuard applied at the controller level', () => {
      const guards = Reflect.getMetadata('__guards__', BookingsController);
      expect(guards).toBeDefined();
      const guardClasses = guards.map((g: any) => g);
      expect(guardClasses).toContain(JwtAuthGuard);
    });
  });

  // ------------------------------------------------------------------
  // POST /api/events/:id/book
  // Requirements: 9.1, 10.1
  // ------------------------------------------------------------------
  describe('POST /api/events/:id/book (book)', () => {
    const eventId = 'event-uuid-1';

    it('should call bookingsService.bookTickets with eventId, userId from JWT, and ticket count', async () => {
      const booking = sampleBooking();
      const bookingResult = { booking, paymentUrl: 'https://checkout.stripe.com/session-123' };
      bookingsService.bookTickets.mockResolvedValue(bookingResult);

      const req = mockRequest();
      const result = await controller.book(eventId, req, { tickets: 2 });

      expect(bookingsService.bookTickets).toHaveBeenCalledWith(eventId, 'user-uuid-1', 2);
      expect(result).toEqual(bookingResult);
    });

    it('should return the booking with payment URL', async () => {
      const booking = sampleBooking();
      const bookingResult = { booking, paymentUrl: 'https://checkout.stripe.com/session-456' };
      bookingsService.bookTickets.mockResolvedValue(bookingResult);

      const req = mockRequest();
      const result = await controller.book(eventId, req, { tickets: 3 });

      expect(result).toHaveProperty('booking');
      expect(result).toHaveProperty('paymentUrl');
      expect(result.booking).toHaveProperty('id');
      expect(result.booking).toHaveProperty('status', 'PENDING');
    });

    it('should propagate ConflictException from the service', async () => {
      const { ConflictException } = await import('@nestjs/common');
      bookingsService.bookTickets.mockRejectedValue(
        new ConflictException('Not enough seats available'),
      );

      const req = mockRequest();
      await expect(controller.book(eventId, req, { tickets: 500 })).rejects.toThrow(
        ConflictException,
      );
    });

    it('should propagate BadRequestException from the service', async () => {
      const { BadRequestException } = await import('@nestjs/common');
      bookingsService.bookTickets.mockRejectedValue(
        new BadRequestException('Tickets must be at least 1'),
      );

      const req = mockRequest();
      await expect(controller.book(eventId, req, { tickets: 0 })).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  // ------------------------------------------------------------------
  // GET /api/bookings/me
  // Requirements: 13.1, 13.2
  // ------------------------------------------------------------------
  describe('GET /api/bookings/me (findMyBookings)', () => {
    it('should call bookingsService.findUserBookings with userId from JWT', async () => {
      const bookings = [sampleBooking(), sampleBooking({ id: 'booking-uuid-2' })];
      bookingsService.findUserBookings.mockResolvedValue(bookings);

      const req = mockRequest();
      const result = await controller.findMyBookings(req);

      expect(bookingsService.findUserBookings).toHaveBeenCalledWith('user-uuid-1');
      expect(result).toEqual(bookings);
      expect(result).toHaveLength(2);
    });

    it('should return an empty array when user has no bookings', async () => {
      bookingsService.findUserBookings.mockResolvedValue([]);

      const req = mockRequest();
      const result = await controller.findMyBookings(req);

      expect(result).toEqual([]);
    });

    it('should include booking details in the response', async () => {
      const bookings = [
        sampleBooking({
          event: {
            id: 'event-uuid-1',
            name: 'Summer Concert',
            venue: 'Central Park',
            city: 'New York',
          },
        }),
      ];
      bookingsService.findUserBookings.mockResolvedValue(bookings);

      const req = mockRequest();
      const result = await controller.findMyBookings(req);

      expect(result[0]).toHaveProperty('id');
      expect(result[0]).toHaveProperty('tickets');
      expect(result[0]).toHaveProperty('totalPrice');
      expect(result[0]).toHaveProperty('status');
      expect(result[0]).toHaveProperty('event');
    });
  });

  // ------------------------------------------------------------------
  // POST /api/bookings/:id/cancel
  // Requirements: 14.1
  // ------------------------------------------------------------------
  describe('POST /api/bookings/:id/cancel (cancel)', () => {
    const bookingId = 'booking-uuid-1';

    it('should call bookingsService.cancelBooking with bookingId and userId from JWT', async () => {
      const cancelledBooking = sampleBooking({ status: 'CANCELLED' });
      bookingsService.cancelBooking.mockResolvedValue(cancelledBooking);

      const req = mockRequest();
      const result = await controller.cancel(bookingId, req);

      expect(bookingsService.cancelBooking).toHaveBeenCalledWith(bookingId, 'user-uuid-1');
      expect(result).toEqual(cancelledBooking);
    });

    it('should return the cancelled booking with updated status', async () => {
      const cancelledBooking = sampleBooking({ status: 'CANCELLED' });
      bookingsService.cancelBooking.mockResolvedValue(cancelledBooking);

      const req = mockRequest();
      const result = await controller.cancel(bookingId, req);

      expect(result).toHaveProperty('status', 'CANCELLED');
    });

    it('should propagate ForbiddenException from the service', async () => {
      const { ForbiddenException } = await import('@nestjs/common');
      bookingsService.cancelBooking.mockRejectedValue(
        new ForbiddenException('You can only cancel your own bookings'),
      );

      const req = mockRequest();
      await expect(controller.cancel(bookingId, req)).rejects.toThrow(ForbiddenException);
    });

    it('should propagate NotFoundException from the service', async () => {
      const { NotFoundException } = await import('@nestjs/common');
      bookingsService.cancelBooking.mockRejectedValue(
        new NotFoundException('Booking not found'),
      );

      const req = mockRequest();
      await expect(controller.cancel('nonexistent-id', req)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should propagate ConflictException for already cancelled bookings', async () => {
      const { ConflictException } = await import('@nestjs/common');
      bookingsService.cancelBooking.mockRejectedValue(
        new ConflictException('Booking is already cancelled/expired'),
      );

      const req = mockRequest();
      await expect(controller.cancel(bookingId, req)).rejects.toThrow(ConflictException);
    });
  });
});
