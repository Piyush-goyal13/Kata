import {
  Injectable,
  ConflictException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateEventDto } from './dto/create-event.dto.js';
import { UpdateEventDto } from './dto/update-event.dto.js';
import { SearchEventDto } from './dto/search-event.dto.js';

import { randomBytes } from 'crypto';

@Injectable()
export class EventsService {
  constructor(private readonly prisma: PrismaService) {}

  private generateEventCode(): string {
    return 'EVT-' + randomBytes(4).toString('hex').toUpperCase();
  }

  async create(dto: CreateEventDto) {
    const requiredFields = [
      'name',
      'venue',
      'city',
      'category',
      'dateTime',
      'ticketPrice',
      'seatsAvailable',
    ] as const;

    for (const field of requiredFields) {
      if (dto[field] === undefined || dto[field] === null || dto[field] === '') {
        throw new BadRequestException(`Missing required field: ${field}`);
      }
    }

    // Auto-generate a unique event code
    let eventCode = dto.eventCode || this.generateEventCode();
    let attempts = 0;
    while (attempts < 5) {
      const existing = await this.prisma.event.findUnique({
        where: { eventCode },
      });
      if (!existing) break;
      if (dto.eventCode) {
        // Admin provided a specific code that's taken
        throw new ConflictException('Event code already exists');
      }
      // Auto-generated code collided, try again
      eventCode = this.generateEventCode();
      attempts++;
    }

    return this.prisma.event.create({
      data: { ...dto, eventCode },
    });
  }

  async findUpcoming() {
    return this.prisma.event.findMany({
      where: {
        dateTime: { gt: new Date() },
      },
      orderBy: { dateTime: 'asc' },
    });
  }

  async search(dto: SearchEventDto) {
    const where: Record<string, unknown> = {};

    if (dto.name) {
      where.name = { contains: dto.name, mode: 'insensitive' };
    }

    if (dto.venue) {
      where.venue = { contains: dto.venue, mode: 'insensitive' };
    }

    if (dto.category) {
      where.category = dto.category;
    }

    if (dto.city) {
      where.city = { contains: dto.city, mode: 'insensitive' };
    }

    if (dto.startDate || dto.endDate) {
      const dateFilter: Record<string, unknown> = {};
      if (dto.startDate) dateFilter.gte = dto.startDate;
      if (dto.endDate) dateFilter.lte = dto.endDate;
      where.dateTime = dateFilter;
    }

    if (dto.minPrice !== undefined || dto.maxPrice !== undefined) {
      const priceFilter: Record<string, unknown> = {};
      if (dto.minPrice !== undefined) priceFilter.gte = dto.minPrice;
      if (dto.maxPrice !== undefined) priceFilter.lte = dto.maxPrice;
      where.ticketPrice = priceFilter;
    }

    return this.prisma.event.findMany({ where });
  }

  async findOne(id: string) {
    const event = await this.prisma.event.findUnique({ where: { id } });

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    return event;
  }

  async update(id: string, dto: UpdateEventDto) {
    const event = await this.prisma.event.findUnique({ where: { id } });

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    if (dto.eventCode && dto.eventCode !== event.eventCode) {
      const conflict = await this.prisma.event.findUnique({
        where: { eventCode: dto.eventCode },
      });

      if (conflict) {
        throw new ConflictException('Event code already exists');
      }
    }

    return this.prisma.event.update({
      where: { id },
      data: dto,
    });
  }

  async remove(id: string) {
    const event = await this.prisma.event.findUnique({ where: { id } });

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    await this.prisma.event.delete({ where: { id } });

    return { message: 'Event deleted successfully' };
  }

  async addSeats(id: string, seats: number) {
    const event = await this.prisma.event.findUnique({ where: { id } });

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    return this.prisma.event.update({
      where: { id },
      data: { seatsAvailable: { increment: seats } },
    });
  }

  async findForDashboard(preferredCity?: string) {
    const events = await this.prisma.event.findMany({
      where: {
        dateTime: { gt: new Date() },
      },
      orderBy: { dateTime: 'asc' },
    });

    if (!preferredCity) {
      return events;
    }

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
