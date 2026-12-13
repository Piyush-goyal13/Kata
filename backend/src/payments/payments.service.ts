import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { Booking } from '@prisma/client';

const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';
const USE_STRIPE = process.env.STRIPE_SECRET_KEY && !process.env.STRIPE_SECRET_KEY.includes('placeholder');

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);
  private stripe: any = null;
  private webhookSecret: string;

  constructor(private readonly prisma: PrismaService) {
    this.webhookSecret = process.env.STRIPE_WEBHOOK_SECRET || '';

    if (USE_STRIPE) {
      import('stripe').then((m) => {
        const Stripe = m.default;
        this.stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
          apiVersion: '2026-11-18.endive' as any,
        });
        this.logger.log('Stripe payment gateway initialized');
      });
    } else {
      this.logger.warn('Stripe not configured — using simulated payments');
    }
  }

  async createCheckoutSession(booking: Booking, event: any): Promise<string> {
    // If Stripe is configured, use real checkout
    if (this.stripe) {
      const session = await this.stripe.checkout.sessions.create({
        mode: 'payment',
        line_items: [
          {
            price_data: {
              currency: 'inr',
              product_data: { name: String(event.name) },
              unit_amount: Number(event.ticketPrice) * 100,
            },
            quantity: booking.tickets,
          },
        ],
        metadata: { bookingId: booking.id },
        success_url: `${FRONTEND_URL}/payment/success?booking_id=${booking.id}`,
        cancel_url: `${FRONTEND_URL}/payment/cancel`,
      });

      await this.prisma.booking.update({
        where: { id: booking.id },
        data: { stripeSessionId: session.id },
      });

      return session.url as string;
    }

    // Simulated payment: auto-confirm and redirect to success page
    await this.prisma.booking.update({
      where: { id: booking.id },
      data: { status: 'CONFIRMED', stripeSessionId: `sim_${booking.id}` },
    });

    this.logger.log(`Simulated payment for booking ${booking.id} — auto-confirmed`);
    return `${FRONTEND_URL}/payment/success?booking_id=${booking.id}`;
  }

  async handleWebhook(payload: Buffer, signature: string): Promise<void> {
    if (!this.stripe) {
      throw new BadRequestException('Stripe not configured');
    }

    let stripeEvent: any;
    try {
      stripeEvent = this.stripe.webhooks.constructEvent(
        payload,
        signature,
        this.webhookSecret,
      );
    } catch {
      throw new BadRequestException('Webhook signature verification failed');
    }

    if (stripeEvent.type === 'checkout.session.completed') {
      const session = stripeEvent.data.object;
      const bookingId = session.metadata?.bookingId;
      if (bookingId) {
        await this.prisma.booking.update({
          where: { id: bookingId },
          data: { status: 'CONFIRMED' },
        });
      }
    }
  }
}
