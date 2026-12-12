import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { PaymentsController } from './payments.controller.js';
import { PaymentsService } from './payments.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';

describe('PaymentsController', () => {
  let controller: PaymentsController;
  let paymentsService: {
    handleWebhook: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    paymentsService = {
      handleWebhook: vi.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [PaymentsController],
      providers: [
        { provide: PaymentsService, useValue: paymentsService },
      ],
    }).compile();

    controller = module.get<PaymentsController>(PaymentsController);
  });

  // ------------------------------------------------------------------
  // Guard metadata checks
  // Requirements: 10.2, 10.5
  // The webhook endpoint is called by Stripe, not by authenticated
  // users, so it must NOT be protected by JwtAuthGuard.
  // ------------------------------------------------------------------
  describe('Guards', () => {
    it('should NOT have JwtAuthGuard applied at the controller level', () => {
      const guards = Reflect.getMetadata('__guards__', PaymentsController);
      if (guards) {
        const guardClasses = guards.map((g: any) => g);
        expect(guardClasses).not.toContain(JwtAuthGuard);
      }
      // No guards at all is also acceptable
    });

    it('should NOT have JwtAuthGuard on the webhook method', () => {
      // Check method-level guards on the webhook handler
      const methodGuards = Reflect.getMetadata(
        '__guards__',
        PaymentsController.prototype.handleWebhook,
      );
      if (methodGuards) {
        const guardClasses = methodGuards.map((g: any) => g);
        expect(guardClasses).not.toContain(JwtAuthGuard);
      }
      // No guards is also acceptable — webhook is unauthenticated
    });
  });

  // ------------------------------------------------------------------
  // POST /api/payments/webhook
  // Requirements: 10.2, 10.5
  // ------------------------------------------------------------------
  describe('POST /api/payments/webhook (handleWebhook)', () => {
    const rawBody = Buffer.from('raw-stripe-event-body');
    const stripeSignature = 'whsec_test_signature_abc';

    it('should call paymentsService.handleWebhook with raw body and stripe-signature header', async () => {
      paymentsService.handleWebhook.mockResolvedValue(undefined);

      await controller.handleWebhook(rawBody, stripeSignature);

      expect(paymentsService.handleWebhook).toHaveBeenCalledWith(
        rawBody,
        stripeSignature,
      );
      expect(paymentsService.handleWebhook).toHaveBeenCalledTimes(1);
    });

    it('should return 200 (void) on successful processing', async () => {
      paymentsService.handleWebhook.mockResolvedValue(undefined);

      const result = await controller.handleWebhook(rawBody, stripeSignature);

      // NestJS returns 200 by default for @Post() handlers
      // A void return confirms no body, 200 status
      expect(result).toBeUndefined();
    });

    it('should propagate BadRequestException when signature verification fails', async () => {
      paymentsService.handleWebhook.mockRejectedValue(
        new BadRequestException('Webhook signature verification failed'),
      );

      await expect(
        controller.handleWebhook(rawBody, 'invalid-signature'),
      ).rejects.toThrow(BadRequestException);

      await expect(
        controller.handleWebhook(rawBody, 'invalid-signature'),
      ).rejects.toThrow('Webhook signature verification failed');
    });

    it('should pass the exact raw body buffer to the service (not parsed JSON)', async () => {
      const specificRawBody = Buffer.from('{"type":"checkout.session.completed"}');
      paymentsService.handleWebhook.mockResolvedValue(undefined);

      await controller.handleWebhook(specificRawBody, stripeSignature);

      const passedBody = paymentsService.handleWebhook.mock.calls[0][0];
      expect(Buffer.isBuffer(passedBody)).toBe(true);
      expect(passedBody).toBe(specificRawBody);
    });
  });
});
