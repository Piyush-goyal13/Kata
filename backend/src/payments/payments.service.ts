import { BadRequestException, Injectable } from '@nestjs/common';
import Stripe from 'stripe';
import { PrismaService } from '../prisma/prisma.service.js';
import { Booking, Event } from '@prisma/client';

@Injectable()
export class PaymentsService {
  private stripe: Stripe;
  private webhookSecret: string;

  constructor(private readonly prisma: PrismaService) {
    this.stripe = new Stripe(
      process.env.STRIPE_SECRET_KEY || 'sk_test_placeholder',
      { apiVersion: '2026-11-18.endive' },
    );
    this.webhookSecret =
      process.env.STRIPE_WEBHOOK_SECRET || 'whsec_test_placeholder';
  }

  async createCheckoutSession(booking: Booking, event: any): Promise<string> {
    const unitAmount = Number(event.ticketPrice) * 100;
    const eventName = String(event.name);
    const session = await this.stripe.checkout.sessions.create({
      mode: 'payment',
      line_items: [
        {
          price_data: {
            currency: 'inr',
            product_data: {
              name: eventName,
            },
            unit_amount: unitAmount,
          },
          quantity: booking.tickets,
        },
      ],
      metadata: {
        bookingId: booking.id,
      },
      success_url: `${process.env.FRONTEND_URL || 'http://localhost:5173'}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.FRONTEND_URL || 'http://localhost:5173'}/payment/cancel`,
    });

    await this.prisma.booking.update({
      where: { id: booking.id },
      data: { stripeSessionId: session.id },
    });

    return session.url as string;
  }

  async handleWebhook(payload: Buffer, signature: string): Promise<void> {
    let stripeEvent: Stripe.Event;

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
      const session = stripeEvent.data.object as Stripe.Checkout.Session;
      const bookingId = session.metadata?.bookingId;

      if (bookingId) {
        await this.prisma.booking.update({
          where: { id: bookingId },
          data: { status: 'CONFIRMED' },
        });
      }
    }

    // checkout.session.expired: do nothing — booking stays PENDING, user can retry
  }
}
