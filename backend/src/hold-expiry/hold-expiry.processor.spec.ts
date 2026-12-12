import { Test, TestingModule } from '@nestjs/testing';
import { HoldExpiryProcessor } from './hold-expiry.processor.js';
import { PrismaService } from '../prisma/prisma.service.js';

describe('HoldExpiryProcessor', () => {
  let processor: HoldExpiryProcessor;

  // Mock transaction client passed into the $transaction callback
  let txClient: {
    booking: { update: ReturnType<typeof vi.fn> };
    event: { update: ReturnType<typeof vi.fn> };
  };

  let prisma: {
    booking: {
      findMany: ReturnType<typeof vi.fn>;
    };
    $transaction: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    txClient = {
      booking: { update: vi.fn().mockResolvedValue({}) },
      event: { update: vi.fn().mockResolvedValue({}) },
    };

    prisma = {
      booking: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      $transaction: vi.fn(
        async (cb: (tx: typeof txClient) => Promise<unknown>) => cb(txClient),
      ),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        HoldExpiryProcessor,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    processor = module.get<HoldExpiryProcessor>(HoldExpiryProcessor);
  });

  // ----------------------------------------------------------------
  // Helpers
  // ----------------------------------------------------------------
  const mockJob = { id: 'test-job-1' } as any;

  const expiredBooking = (overrides: Record<string, unknown> = {}) => ({
    id: 'booking-1',
    userId: 'user-1',
    eventId: 'event-1',
    tickets: 2,
    totalPrice: 100,
    status: 'PENDING',
    stripeSessionId: null,
    holdExpiresAt: new Date(Date.now() - 60_000), // expired 1 min ago
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  });

  // ================================================================
  // handleExpiry
  // Requirements: 11.1, 11.2, 11.3, 10.4
  // ================================================================
  describe('handleExpiry', () => {
    it('should query for all PENDING bookings where holdExpiresAt is in the past', async () => {
      prisma.booking.findMany.mockResolvedValue([]);

      await processor.handleExpiry(mockJob);

      expect(prisma.booking.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: 'PENDING',
            holdExpiresAt: expect.objectContaining({
              lt: expect.any(Date),
            }),
          }),
        }),
      );
    });

    it('should mark expired pending bookings as EXPIRED', async () => {
      const booking = expiredBooking();
      prisma.booking.findMany.mockResolvedValue([booking]);

      await processor.handleExpiry(mockJob);

      expect(txClient.booking.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: booking.id },
          data: expect.objectContaining({ status: 'EXPIRED' }),
        }),
      );
    });

    it('should restore seats by incrementing seatsAvailable for each expired booking', async () => {
      const booking = expiredBooking({ tickets: 3, eventId: 'event-1' });
      prisma.booking.findMany.mockResolvedValue([booking]);

      await processor.handleExpiry(mockJob);

      expect(txClient.event.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'event-1' },
          data: { seatsAvailable: { increment: 3 } },
        }),
      );
    });

    it('should NOT touch bookings that are still within the hold period', async () => {
      // The findMany query filters by holdExpiresAt < now, so non-expired
      // bookings are excluded at the database level — no results returned.
      prisma.booking.findMany.mockResolvedValue([]);

      await processor.handleExpiry(mockJob);

      expect(txClient.booking.update).not.toHaveBeenCalled();
      expect(txClient.event.update).not.toHaveBeenCalled();
    });

    it('should NOT touch bookings that are already CONFIRMED', async () => {
      // The findMany query filters by status = PENDING, so CONFIRMED
      // bookings are excluded at the database level — no results returned.
      prisma.booking.findMany.mockResolvedValue([]);

      await processor.handleExpiry(mockJob);

      expect(txClient.booking.update).not.toHaveBeenCalled();
      expect(txClient.event.update).not.toHaveBeenCalled();
    });

    it('should NOT touch bookings that are already CANCELLED', async () => {
      // The findMany query filters by status = PENDING, so CANCELLED
      // bookings are excluded at the database level — no results returned.
      prisma.booking.findMany.mockResolvedValue([]);

      await processor.handleExpiry(mockJob);

      expect(txClient.booking.update).not.toHaveBeenCalled();
      expect(txClient.event.update).not.toHaveBeenCalled();
    });

    it('should handle multiple expired bookings in one run', async () => {
      const booking1 = expiredBooking({
        id: 'booking-1',
        eventId: 'event-1',
        tickets: 2,
      });
      const booking2 = expiredBooking({
        id: 'booking-2',
        eventId: 'event-2',
        tickets: 4,
      });
      prisma.booking.findMany.mockResolvedValue([booking1, booking2]);

      await processor.handleExpiry(mockJob);

      // Both bookings marked EXPIRED
      expect(txClient.booking.update).toHaveBeenCalledTimes(2);
      expect(txClient.booking.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'booking-1' },
          data: expect.objectContaining({ status: 'EXPIRED' }),
        }),
      );
      expect(txClient.booking.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'booking-2' },
          data: expect.objectContaining({ status: 'EXPIRED' }),
        }),
      );

      // Seats restored for both events
      expect(txClient.event.update).toHaveBeenCalledTimes(2);
      expect(txClient.event.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'event-1' },
          data: { seatsAvailable: { increment: 2 } },
        }),
      );
      expect(txClient.event.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'event-2' },
          data: { seatsAvailable: { increment: 4 } },
        }),
      );
    });
  });
});
