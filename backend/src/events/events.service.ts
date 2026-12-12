import {
  Injectable,
  ConflictException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateEventDto } from './dto/create-event.dto.js';
import { UpdateEventDto } from './dto/update-event.dto.js';
import { SearchEventDto } from './dto/search-event.dto.js';

@Injectable()
export class EventsService {
  constructor(private readonly prisma: PrismaService) {}

  private generateEventCode(): string {
    return 'EVT-' + randomBytes(4).toString('hex').toUpperCase();
  }

  async create(dto: CreateEventDto) {
    if (!dto.tiers || dto.tiers.length === 0) {
      throw new BadRequestException('At least one seat tier is required');
    }

    // Auto-generate event code if not provided
    let eventCode = dto.eventCode || this.generateEventCode();
    let attempts = 0;
    while (attempts < 5) {
      const existing = await this.prisma.event.findUnique({
        where: { eventCode },
      });
      if (!existing) break;
      if (dto.eventCode) {
        throw new ConflictException('Event code already exists');
      }
      eventCode = this.generateEventCode();
      attempts++;
    }

    const { tiers, ...eventData } = dto;

    return this.prisma.event.create({
      data: {
        ...eventData,
        eventCode,
        tiers: {
          create: tiers.map((tier) => ({
            name: tier.name,
            price: tier.price,
            totalSeats: tier.totalSeats,
            availableSeats: tier.totalSeats,
          })),
        },
      },
      include: { tiers: true },
    });
  }

  async findUpcoming() {
    return this.prisma.event.findMany({
      where: { dateTime: { gt: new Date() } },
      orderBy: { dateTime: 'asc' },
      include: { tiers: true },
    });
  }

  async search(dto: SearchEventDto) {
    const where: Record<string, unknown> = {};

    if (dto.name) where.name = { contains: dto.name, mode: 'insensitive' };
    if (dto.venue) where.venue = { contains: dto.venue, mode: 'insensitive' };
    if (dto.category) where.category = dto.category;
    if (dto.city) where.city = { contains: dto.city, mode: 'insensitive' };

    if (dto.startDate || dto.endDate) {
      const dateFilter: Record<string, unknown> = {};
      if (dto.startDate) dateFilter.gte = dto.startDate;
      if (dto.endDate) dateFilter.lte = dto.endDate;
      where.dateTime = dateFilter;
    }

    if (dto.minPrice !== undefined || dto.maxPrice !== undefined) {
      // Filter by any tier having a price in range
      const priceFilter: Record<string, unknown> = {};
      if (dto.minPrice !== undefined) priceFilter.gte = dto.minPrice;
      if (dto.maxPrice !== undefined) priceFilter.lte = dto.maxPrice;
      where.tiers = { some: { price: priceFilter } };
    }

    return this.prisma.event.findMany({ where, include: { tiers: true } });
  }

  async findOne(id: string) {
    const event = await this.prisma.event.findUnique({
      where: { id },
      include: { tiers: true },
    });
    if (!event) throw new NotFoundException('Event not found');
    return event;
  }

  async update(id: string, dto: UpdateEventDto) {
    const event = await this.prisma.event.findUnique({ where: { id } });
    if (!event) throw new NotFoundException('Event not found');

    if (dto.eventCode && dto.eventCode !== event.eventCode) {
      const conflict = await this.prisma.event.findUnique({
        where: { eventCode: dto.eventCode },
      });
      if (conflict) throw new ConflictException('Event code already exists');
    }

    const { tiers, ...eventData } = dto as any;

    return this.prisma.event.update({
      where: { id },
      data: eventData,
      include: { tiers: true },
    });
  }

  async remove(id: string) {
    const event = await this.prisma.event.findUnique({ where: { id } });
    if (!event) throw new NotFoundException('Event not found');
    await this.prisma.event.delete({ where: { id } });
    return { message: 'Event deleted successfully' };
  }

  async addSeats(id: string, tierId: string, seats: number) {
    const tier = await this.prisma.seatTier.findUnique({ where: { id: tierId } });
    if (!tier || tier.eventId !== id) {
      throw new NotFoundException('Seat tier not found for this event');
    }

    return this.prisma.seatTier.update({
      where: { id: tierId },
      data: {
        totalSeats: { increment: seats },
        availableSeats: { increment: seats },
      },
    });
  }

  async findForDashboard(preferredCity?: string) {
    const events = await this.prisma.event.findMany({
      where: { dateTime: { gt: new Date() } },
      orderBy: { dateTime: 'asc' },
      include: { tiers: true },
    });

    if (!preferredCity) return events;

    const cityLower = preferredCity.toLowerCase();
    const preferred = events.filter(
      (e: { city: string }) => e.city.toLowerCase() === cityLower,
    );
    const others = events.filter(
      (e: { city: string }) => e.city.toLowerCase() !== cityLower,
    );
    return [...preferred, ...others];
  }
}
