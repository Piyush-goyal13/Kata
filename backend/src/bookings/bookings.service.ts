import {
  Injectable,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { PaymentsService } from '../payments/payments.service.js';

const HOLD_DURATION_MS = Number(process.env.HOLD_DURATION_MS) || 600_000; // 10 minutes

@Injectable()
export class BookingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly paymentsService: PaymentsService,
  ) {}

  async bookTickets(eventId: string, userId: string, tickets: number) {
    if (!Number.isInteger(tickets) || tickets < 1) {
      throw new BadRequestException(
        'Tickets must be a whole number and at least 1',
      );
    }

    const { booking, event } = await this.prisma.$transaction(async (tx: any) => {
      // Lock the event row to prevent concurrent overselling
      const [evt] = await tx.$queryRaw`
        SELECT * FROM "Event" WHERE id = ${eventId} FOR UPDATE
      `;

      if (!evt) {
        throw new NotFoundException('Event not found');
      }

      if (new Date(evt.dateTime) <= new Date()) {
        throw new ConflictException('Cannot book a past event');
      }

      if (evt.seatsAvailable < tickets) {
        throw new ConflictException('Not enough seats available');
      }

      // Decrement seats
      await tx.event.update({
        where: { id: eventId },
        data: { seatsAvailable: { decrement: tickets } },
      });

      // Create booking
      const bk = await tx.booking.create({
        data: {
          userId,
          eventId,
          tickets,
          totalPrice: Number(evt.ticketPrice) * tickets,
          status: 'PENDING',
          holdExpiresAt: new Date(Date.now() + HOLD_DURATION_MS),
        },
      });

      return { booking: bk, event: evt };
    });

    // Create Stripe Checkout Session and return payment URL
    const paymentUrl = await this.paymentsService.createCheckoutSession(booking, event);

    return { booking, paymentUrl };
  }

  async findUserBookings(userId: string) {
    return this.prisma.booking.findMany({
      where: { userId },
      include: { event: true },
    });
  }

  async cancelBooking(bookingId: string, userId: string) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: { event: true },
    });

    if (!booking) {
      throw new NotFoundException('Booking not found');
    }

    if (booking.userId !== userId) {
      throw new ForbiddenException(
        'You can only cancel your own bookings',
      );
    }

    if (booking.status === 'CANCELLED' || booking.status === 'EXPIRED') {
      throw new ConflictException(
        'Booking is already cancelled/expired',
      );
    }

    if (new Date((booking as any).event.dateTime) <= new Date()) {
      throw new ConflictException('Cannot cancel a booking for a past event');
    }

    // Mark booking as cancelled and restore seats
    const cancelledBooking = await this.prisma.booking.update({
      where: { id: bookingId },
      data: { status: 'CANCELLED' },
    });

    await this.prisma.event.update({
      where: { id: booking.eventId },
      data: { seatsAvailable: { increment: booking.tickets } },
    });

    return cancelledBooking;
  }
}
