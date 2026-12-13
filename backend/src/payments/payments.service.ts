import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { createHmac } from 'crypto';
import Razorpay from 'razorpay';
import { PrismaService } from '../prisma/prisma.service.js';
import { Booking } from '@prisma/client';

const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';
const KEY_ID = process.env.RAZORPAY_KEY_ID || '';
const KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || '';
const USE_RAZORPAY = KEY_ID.startsWith('rzp_');

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);
  private razorpay: InstanceType<typeof Razorpay> | null = null;

  constructor(private readonly prisma: PrismaService) {
    if (USE_RAZORPAY) {
      this.razorpay = new Razorpay({ key_id: KEY_ID, key_secret: KEY_SECRET });
      this.logger.log('Razorpay payment gateway initialized');
    } else {
      this.logger.warn('Razorpay not configured — using simulated payments');
    }
  }

  /**
   * Create a Razorpay order for a booking.
   * Returns the order details the frontend needs to open the checkout popup.
   */
  async createOrder(booking: Booking, event: any) {
    if (!this.razorpay) {
      // Simulated payment: auto-confirm
      await this.prisma.booking.update({
        where: { id: booking.id },
        data: { status: 'CONFIRMED', stripeSessionId: `sim_${booking.id}` },
      });
      this.logger.log(`Simulated payment for booking ${booking.id}`);
      return {
        simulated: true,
        redirectUrl: `${FRONTEND_URL}/payment/success?booking_id=${booking.id}`,
      };
    }

    const amountInPaise = Math.round(Number(booking.totalPrice) * 100);

    const order = await this.razorpay.orders.create({
      amount: amountInPaise,
      currency: 'INR',
      receipt: booking.id,
      notes: {
        bookingId: booking.id,
        eventName: String(event.name),
        tierName: String(booking.tierName),
        tickets: String(booking.tickets),
      },
    });

    // Store the razorpay order ID on the booking
    await this.prisma.booking.update({
      where: { id: booking.id },
      data: { stripeSessionId: order.id },
    });

    return {
      simulated: false,
      orderId: order.id,
      amount: amountInPaise,
      currency: 'INR',
      keyId: KEY_ID,
      bookingId: booking.id,
    };
  }

  /**
   * Verify the Razorpay payment signature and confirm the booking.
   */
  async verifyPayment(
    razorpayOrderId: string,
    razorpayPaymentId: string,
    razorpaySignature: string,
  ) {
    // Verify signature
    const expectedSignature = createHmac('sha256', KEY_SECRET)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest('hex');

    if (expectedSignature !== razorpaySignature) {
      throw new BadRequestException('Payment verification failed — invalid signature');
    }

    // Find the booking by the stored order ID
    const booking = await this.prisma.booking.findFirst({
      where: { stripeSessionId: razorpayOrderId },
    });

    if (!booking) {
      throw new BadRequestException('Booking not found for this order');
    }

    if (booking.status !== 'PENDING') {
      return { message: 'Booking already processed', bookingId: booking.id };
    }

    await this.prisma.booking.update({
      where: { id: booking.id },
      data: { status: 'CONFIRMED' },
    });

    return { message: 'Payment verified and booking confirmed', bookingId: booking.id };
  }

  /**
   * Handle Razorpay webhook events (optional, as backup to frontend verification).
   */
  async handleWebhook(payload: Buffer, signature: string): Promise<void> {
    const expectedSignature = createHmac('sha256', KEY_SECRET)
      .update(payload)
      .digest('hex');

    if (expectedSignature !== signature) {
      throw new BadRequestException('Webhook signature verification failed');
    }

    const event = JSON.parse(payload.toString());

    if (event.event === 'payment.captured') {
      const orderId = event.payload?.payment?.entity?.order_id;
      if (orderId) {
        const booking = await this.prisma.booking.findFirst({
          where: { stripeSessionId: orderId },
        });
        if (booking && booking.status === 'PENDING') {
          await this.prisma.booking.update({
            where: { id: booking.id },
            data: { status: 'CONFIRMED' },
          });
        }
      }
    }
  }
}
