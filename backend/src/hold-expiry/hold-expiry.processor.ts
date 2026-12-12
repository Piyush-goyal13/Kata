import { Process, Processor } from '@nestjs/bull';
import { Logger } from '@nestjs/common';
import * as Bull from 'bull';
import { PrismaService } from '../prisma/prisma.service.js';

@Processor('hold-expiry')
export class HoldExpiryProcessor {
  private readonly logger = new Logger(HoldExpiryProcessor.name);

  constructor(private readonly prisma: PrismaService) {}

  @Process()
  async handleExpiry(job: Bull.Job): Promise<void> {
    const expiredBookings = await this.prisma.booking.findMany({
      where: {
        status: 'PENDING',
        holdExpiresAt: { lt: new Date() },
      },
    });

    if (expiredBookings.length === 0) {
      return;
    }

    await this.prisma.$transaction(async (tx) => {
      for (const booking of expiredBookings) {
        await tx.booking.update({
          where: { id: booking.id },
          data: { status: 'EXPIRED' },
        });

        await tx.seatTier.update({
          where: { id: booking.seatTierId },
          data: { availableSeats: { increment: booking.tickets } },
        });
      }
    });

    this.logger.log(
      `Processed ${expiredBookings.length} expired booking(s)`,
    );
  }
}
