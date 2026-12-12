import {
  Injectable,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { PaymentsService } from '../payments/payments.service.js';

const HOLD_DURATION_MS = Number(process.env.HOLD_DURATION_MS) || 600_000;

@Injectable()
export class BookingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly paymentsService: PaymentsService,
  ) {}

  async bookTickets(eventId: string, userId: string, tierId: string, tickets: number) {
    if (!Number.isInteger(tickets) || tickets < 1) {
      throw new BadRequestException('Tickets must be a whole number and at least 1');
    }

    const { booking, event, tier } = await this.prisma.$transaction(async (tx: any) => {
      // Lock the event row
      const [evt] = await tx.$queryRaw`
        SELECT * FROM "Event" WHERE id = ${eventId} FOR UPDATE
      `;
      if (!evt) throw new NotFoundException('Event not found');
      if (new Date(evt.dateTime) <= new Date()) {
        throw new ConflictException('Cannot book a past event');
      }

      // Lock the seat tier row
      const [tierRow] = await tx.$queryRaw`
        SELECT * FROM "SeatTier" WHERE id = ${tierId} AND "eventId" = ${eventId} FOR UPDATE
      `;
      if (!tierRow) throw new NotFoundException('Seat tier not found for this event');
      if (tierRow.availableSeats < tickets) {
        throw new ConflictException(`Not enough ${tierRow.name} seats available`);
      }

      // Decrement tier seats
      await tx.seatTier.update({
        where: { id: tierId },
        data: { availableSeats: { decrement: tickets } },
      });

      // Create booking
      const bk = await tx.booking.create({
        data: {
          userId,
          eventId,
          seatTierId: tierId,
          tierName: tierRow.name,
          tickets,
          totalPrice: Number(tierRow.price) * tickets,
          status: 'PENDING',
          holdExpiresAt: new Date(Date.now() + HOLD_DURATION_MS),
        },
      });

      return { booking: bk, event: evt, tier: tierRow };
    });

    const paymentUrl = await this.paymentsService.createCheckoutSession(
      booking,
      { ...event, ticketPrice: tier.price, name: `${event.name} (${tier.name})` },
    );

    return { booking, paymentUrl };
  }

  async findUserBookings(userId: string) {
    return this.prisma.booking.findMany({
      where: { userId },
      include: {
        event: { include: { tiers: true } },
        seatTier: true,
      },
    });
  }

  async cancelBooking(bookingId: string, userId: string) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: { event: true },
    });

    if (!booking) throw new NotFoundException('Booking not found');
    if (booking.userId !== userId) {
      throw new ForbiddenException('You can only cancel your own bookings');
    }
    if (booking.status === 'CANCELLED' || booking.status === 'EXPIRED') {
      throw new ConflictException('Booking is already cancelled/expired');
    }
    if (new Date((booking as any).event.dateTime) <= new Date()) {
      throw new ConflictException('Cannot cancel a booking for a past event');
    }

    const cancelledBooking = await this.prisma.booking.update({
      where: { id: bookingId },
      data: { status: 'CANCELLED' },
    });

    // Restore seats to the tier
    await this.prisma.seatTier.update({
      where: { id: booking.seatTierId },
      data: { availableSeats: { increment: booking.tickets } },
    });

    return cancelledBooking;
  }
}
