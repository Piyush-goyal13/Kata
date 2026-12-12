import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { PaymentsService } from './payments.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

// ----------------------------------------------------------------
// Stripe mock
// ----------------------------------------------------------------
const mockStripeCheckoutSessionsCreate = vi.fn();
const mockStripeWebhooksConstructEvent = vi.fn();

vi.mock('stripe', () => {
  const StripeMock = function () {
    return {
      checkout: {
        sessions: {
          create: mockStripeCheckoutSessionsCreate,
        },
      },
      webhooks: {
        constructEvent: mockStripeWebhooksConstructEvent,
      },
    };
  };
  return { default: StripeMock };
});

describe('PaymentsService', () => {
  let paymentsService: PaymentsService;

  let prisma: {
    booking: {
      update: ReturnType<typeof vi.fn>;
    };
  };

  beforeEach(async () => {
    prisma = {
      booking: {
        update: vi.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PaymentsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    paymentsService = module.get<PaymentsService>(PaymentsService);

    vi.clearAllMocks();
  });

  // ----------------------------------------------------------------
  // Helpers
  // ----------------------------------------------------------------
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

  const sampleEvent = (overrides: Record<string, unknown> = {}) => ({
    id: 'event-uuid-1',
    eventCode: 'EVT-001',
    name: 'Summer Concert',
    venue: 'Central Park',
    city: 'New York',
    category: 'CONCERT',
    dateTime: new Date(Date.now() + 86_400_000),
    ticketPrice: 50,
    seatsAvailable: 100,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  });

  // ================================================================
  // createCheckoutSession
  // Requirements: 10.1
  // ================================================================
  describe('createCheckoutSession', () => {
    it('should create a Stripe Checkout Session with correct line items (event name, ticket price, quantity)', async () => {
      const booking = sampleBooking({ tickets: 3, totalPrice: 150 });
      const event = sampleEvent({ name: 'Summer Concert', ticketPrice: 50 });
      const sessionUrl = 'https://checkout.stripe.com/pay/cs_test_123';

      mockStripeCheckoutSessionsCreate.mockResolvedValue({
        id: 'cs_test_123',
        url: sessionUrl,
      });

      await paymentsService.createCheckoutSession(booking as any, event as any);

      expect(mockStripeCheckoutSessionsCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          line_items: [
            expect.objectContaining({
              price_data: expect.objectContaining({
                currency: 'usd',
                product_data: expect.objectContaining({
                  name: 'Summer Concert',
                }),
                unit_amount: 5000, // ticketPrice in cents
              }),
              quantity: 3,
            }),
          ],
          mode: 'payment',
        }),
      );
    });

    it('should include booking ID in the session metadata', async () => {
      const booking = sampleBooking({ id: 'booking-uuid-42' });
      const event = sampleEvent();

      mockStripeCheckoutSessionsCreate.mockResolvedValue({
        id: 'cs_test_456',
        url: 'https://checkout.stripe.com/pay/cs_test_456',
      });

      await paymentsService.createCheckoutSession(booking as any, event as any);

      expect(mockStripeCheckoutSessionsCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          metadata: expect.objectContaining({
            bookingId: 'booking-uuid-42',
          }),
        }),
      );
    });

    it('should set success and cancel URLs', async () => {
      const booking = sampleBooking();
      const event = sampleEvent();

      mockStripeCheckoutSessionsCreate.mockResolvedValue({
        id: 'cs_test_789',
        url: 'https://checkout.stripe.com/pay/cs_test_789',
      });

      await paymentsService.createCheckoutSession(booking as any, event as any);

      expect(mockStripeCheckoutSessionsCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          success_url: expect.any(String),
          cancel_url: expect.any(String),
        }),
      );
    });

    it('should return the session URL', async () => {
      const booking = sampleBooking();
      const event = sampleEvent();
      const sessionUrl = 'https://checkout.stripe.com/pay/cs_test_abc';

      mockStripeCheckoutSessionsCreate.mockResolvedValue({
        id: 'cs_test_abc',
        url: sessionUrl,
      });

      const result = await paymentsService.createCheckoutSession(
        booking as any,
        event as any,
      );

      expect(result).toBe(sessionUrl);
    });
  });

  // ================================================================
  // handleWebhook
  // Requirements: 10.2, 10.3, 10.5
  // ================================================================
  describe('handleWebhook', () => {
    const rawPayload = Buffer.from('raw-body');
    const signature = 'whsec_test_signature';

    it('should update booking status to CONFIRMED when receiving checkout.session.completed event', async () => {
      const bookingId = 'booking-uuid-1';
      mockStripeWebhooksConstructEvent.mockReturnValue({
        type: 'checkout.session.completed',
        data: {
          object: {
            id: 'cs_test_completed',
            metadata: { bookingId },
          },
        },
      });

      prisma.booking.update.mockResolvedValue({
        id: bookingId,
        status: 'CONFIRMED',
      });

      await paymentsService.handleWebhook(rawPayload, signature);

      expect(prisma.booking.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: bookingId },
          data: expect.objectContaining({ status: 'CONFIRMED' }),
        }),
      );
    });

    it('should keep booking as PENDING when receiving checkout.session.expired event', async () => {
      const bookingId = 'booking-uuid-2';
      mockStripeWebhooksConstructEvent.mockReturnValue({
        type: 'checkout.session.expired',
        data: {
          object: {
            id: 'cs_test_expired',
            metadata: { bookingId },
          },
        },
      });

      await paymentsService.handleWebhook(rawPayload, signature);

      // Booking should NOT be updated — it stays PENDING so user can retry
      expect(prisma.booking.update).not.toHaveBeenCalled();
    });

    it('should throw BadRequestException when webhook signature verification fails', async () => {
      mockStripeWebhooksConstructEvent.mockImplementation(() => {
        throw new Error('Webhook signature verification failed');
      });

      await expect(
        paymentsService.handleWebhook(rawPayload, 'invalid-signature'),
      ).rejects.toThrow(BadRequestException);

      expect(prisma.booking.update).not.toHaveBeenCalled();
    });
  });
});
