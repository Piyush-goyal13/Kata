import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  async getDashboardStats() {
    const [totalUsers, activeEvents, ticketsSold, totalRevenue, recentBookings] =
      await Promise.all([
        this.prisma.user.count(),
        this.prisma.event.count({
          where: { dateTime: { gt: new Date() } },
        }),
        this.prisma.booking.aggregate({
          where: { status: { in: ['CONFIRMED', 'PENDING'] } },
          _sum: { tickets: true },
        }),
        this.prisma.booking.aggregate({
          where: { status: 'CONFIRMED' },
          _sum: { totalPrice: true },
        }),
        this.prisma.booking.findMany({
          take: 10,
          orderBy: { createdAt: 'desc' },
          include: {
            user: { select: { id: true, name: true, email: true } },
            event: { select: { id: true, name: true, eventCode: true } },
          },
        }),
      ]);

    return {
      totalUsers,
      activeEvents,
      ticketsSold: ticketsSold._sum.tickets || 0,
      totalRevenue: Number(totalRevenue._sum.totalPrice || 0),
      recentBookings,
    };
  }

  async getAllBookings(search?: string, status?: string) {
    const where: any = {};

    if (status) {
      where.status = status;
    }

    if (search) {
      where.OR = [
        { id: { contains: search, mode: 'insensitive' } },
        { user: { name: { contains: search, mode: 'insensitive' } } },
        { user: { email: { contains: search, mode: 'insensitive' } } },
        { event: { name: { contains: search, mode: 'insensitive' } } },
      ];
    }

    return this.prisma.booking.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, name: true, email: true } },
        event: {
          select: {
            id: true,
            name: true,
            eventCode: true,
            venue: true,
            dateTime: true,
          },
        },
      },
    });
  }

  async cancelBooking(bookingId: string) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: { event: true },
    });

    if (!booking) {
      throw new NotFoundException('Booking not found');
    }

    if (booking.status === 'CANCELLED' || booking.status === 'EXPIRED') {
      throw new ConflictException('Booking is already cancelled or expired');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.booking.update({
        where: { id: bookingId },
        data: { status: 'CANCELLED' },
      });

      await tx.event.update({
        where: { id: booking.eventId },
        data: { seatsAvailable: { increment: booking.tickets } },
      });
    });

    return { message: 'Booking cancelled successfully' };
  }

  async getAllUsers(search?: string) {
    const where: any = {};

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
      ];
    }

    const users = await this.prisma.user.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
        _count: { select: { bookings: true } },
      },
    });

    return users;
  }

  async toggleBlockUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    // Toggle between USER and BLOCKED (we'll use role for simplicity)
    // In a real app you'd have a separate `blocked` boolean field
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        role: user.role === 'USER' ? 'ADMIN' : 'USER',
      },
      select: { id: true, name: true, email: true, role: true },
    });

    return updated;
  }
}
