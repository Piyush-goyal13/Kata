import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { EventsService } from './events.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

describe('EventsService', () => {
  let eventsService: EventsService;
  let prisma: {
    event: {
      create: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      findMany: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      delete: ReturnType<typeof vi.fn>;
    };
  };

  beforeEach(async () => {
    prisma = {
      event: {
        create: vi.fn(),
        findUnique: vi.fn(),
        findMany: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EventsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    eventsService = module.get<EventsService>(EventsService);

    vi.clearAllMocks();
  });

  const sampleEvent = (overrides: Record<string, unknown> = {}) => ({
    id: 'event-uuid-1',
    eventCode: 'EVT-001',
    name: 'Summer Concert',
    venue: 'Central Park',
    city: 'New York',
    category: 'CONCERT',
    dateTime: new Date('2025-12-01T18:00:00Z'),
    ticketPrice: 50.0,
    seatsAvailable: 100,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  });

  // ----------------------------------------------------------------
  // Create Event
  // ----------------------------------------------------------------
  describe('create', () => {
    const createDto = {
      eventCode: 'EVT-001',
      name: 'Summer Concert',
      venue: 'Central Park',
      city: 'New York',
      category: 'CONCERT' as const,
      dateTime: new Date('2025-12-01T18:00:00Z'),
      ticketPrice: 50.0,
      seatsAvailable: 100,
    };

    it('should create an event with all required fields and return it', async () => {
      const created = sampleEvent();
      prisma.event.findUnique.mockResolvedValue(null);
      prisma.event.create.mockResolvedValue(created);

      const result = await eventsService.create(createDto);

      expect(result).toEqual(created);
      expect(prisma.event.findUnique).toHaveBeenCalledWith({
        where: { eventCode: createDto.eventCode },
      });
      expect(prisma.event.create).toHaveBeenCalledWith({
        data: createDto,
      });
    });

    it('should throw ConflictException when event code already exists', async () => {
      prisma.event.findUnique.mockResolvedValue(sampleEvent());

      await expect(eventsService.create(createDto)).rejects.toThrow(
        ConflictException,
      );
      expect(prisma.event.create).not.toHaveBeenCalled();
    });

    it('should throw BadRequestException for invalid/missing fields', async () => {
      const invalidDto = { eventCode: 'EVT-002' } as any;

      await expect(eventsService.create(invalidDto)).rejects.toThrow(
        BadRequestException,
      );
      expect(prisma.event.create).not.toHaveBeenCalled();
    });
  });

  // ----------------------------------------------------------------
  // Update Event
  // ----------------------------------------------------------------
  describe('update', () => {
    const eventId = 'event-uuid-1';

    const updateDto = {
      name: 'Winter Concert',
      venue: 'Madison Square Garden',
    };

    it('should update event details and return updated event', async () => {
      const existing = sampleEvent();
      const updated = sampleEvent({
        name: 'Winter Concert',
        venue: 'Madison Square Garden',
      });

      prisma.event.findUnique.mockResolvedValue(existing);
      prisma.event.update.mockResolvedValue(updated);

      const result = await eventsService.update(eventId, updateDto);

      expect(result).toEqual(updated);
      expect(prisma.event.update).toHaveBeenCalledWith({
        where: { id: eventId },
        data: updateDto,
      });
    });

    it('should throw ConflictException when updating to a duplicate event code', async () => {
      const existing = sampleEvent();
      const conflicting = sampleEvent({
        id: 'event-uuid-2',
        eventCode: 'EVT-TAKEN',
      });

      prisma.event.findUnique
        .mockResolvedValueOnce(existing)          // lookup by id
        .mockResolvedValueOnce(conflicting);      // lookup by new eventCode

      await expect(
        eventsService.update(eventId, { eventCode: 'EVT-TAKEN' }),
      ).rejects.toThrow(ConflictException);

      expect(prisma.event.update).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException when event does not exist', async () => {
      prisma.event.findUnique.mockResolvedValue(null);

      await expect(
        eventsService.update('nonexistent-id', updateDto),
      ).rejects.toThrow(NotFoundException);

      expect(prisma.event.update).not.toHaveBeenCalled();
    });
  });

  // ----------------------------------------------------------------
  // Delete Event
  // ----------------------------------------------------------------
  describe('remove', () => {
    it('should delete event and return success', async () => {
      const existing = sampleEvent();
      prisma.event.findUnique.mockResolvedValue(existing);
      prisma.event.delete.mockResolvedValue(existing);

      const result = await eventsService.remove('event-uuid-1');

      expect(result).toEqual({ message: 'Event deleted successfully' });
      expect(prisma.event.delete).toHaveBeenCalledWith({
        where: { id: 'event-uuid-1' },
      });
    });

    it('should throw NotFoundException when event does not exist', async () => {
      prisma.event.findUnique.mockResolvedValue(null);

      await expect(eventsService.remove('nonexistent-id')).rejects.toThrow(
        NotFoundException,
      );
      expect(prisma.event.delete).not.toHaveBeenCalled();
    });
  });

  // ----------------------------------------------------------------
  // List Upcoming Events
  // ----------------------------------------------------------------
  describe('findUpcoming', () => {
    it('should return only events with dateTime in the future', async () => {
      const futureEvent = sampleEvent({
        dateTime: new Date(Date.now() + 86_400_000),   // tomorrow
      });
      prisma.event.findMany.mockResolvedValue([futureEvent]);

      const result = await eventsService.findUpcoming();

      expect(result).toEqual([futureEvent]);
      expect(prisma.event.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            dateTime: { gt: expect.any(Date) },
          }),
        }),
      );
    });

    it('should not return past events', async () => {
      prisma.event.findMany.mockResolvedValue([]);

      const result = await eventsService.findUpcoming();

      expect(result).toEqual([]);
      // Verify the date filter was applied — only future events are queried
      const call = prisma.event.findMany.mock.calls[0]?.[0];
      expect(call?.where?.dateTime?.gt).toBeInstanceOf(Date);
      expect(call.where.dateTime.gt.getTime()).toBeLessThanOrEqual(Date.now());
    });
  });

  // ----------------------------------------------------------------
  // Search Events
  // ----------------------------------------------------------------
  describe('search', () => {
    it('should filter by name (partial match, case-insensitive)', async () => {
      const event = sampleEvent({ name: 'Summer Concert' });
      prisma.event.findMany.mockResolvedValue([event]);

      const result = await eventsService.search({ name: 'summer' });

      expect(result).toEqual([event]);
      expect(prisma.event.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            name: { contains: 'summer', mode: 'insensitive' },
          }),
        }),
      );
    });

    it('should filter by venue', async () => {
      const event = sampleEvent({ venue: 'Central Park' });
      prisma.event.findMany.mockResolvedValue([event]);

      const result = await eventsService.search({ venue: 'Central Park' });

      expect(result).toEqual([event]);
      expect(prisma.event.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            venue: { contains: 'Central Park', mode: 'insensitive' },
          }),
        }),
      );
    });

    it('should filter by category', async () => {
      const event = sampleEvent({ category: 'SPORTS' });
      prisma.event.findMany.mockResolvedValue([event]);

      const result = await eventsService.search({ category: 'SPORTS' });

      expect(result).toEqual([event]);
      expect(prisma.event.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            category: 'SPORTS',
          }),
        }),
      );
    });

    it('should filter by date range (startDate, endDate)', async () => {
      const startDate = new Date('2025-06-01');
      const endDate = new Date('2025-12-31');
      const event = sampleEvent({
        dateTime: new Date('2025-08-15T18:00:00Z'),
      });
      prisma.event.findMany.mockResolvedValue([event]);

      const result = await eventsService.search({ startDate, endDate });

      expect(result).toEqual([event]);
      expect(prisma.event.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            dateTime: { gte: startDate, lte: endDate },
          }),
        }),
      );
    });

    it('should filter by price range (minPrice, maxPrice)', async () => {
      const event = sampleEvent({ ticketPrice: 50.0 });
      prisma.event.findMany.mockResolvedValue([event]);

      const result = await eventsService.search({
        minPrice: 20,
        maxPrice: 100,
      });

      expect(result).toEqual([event]);
      expect(prisma.event.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            ticketPrice: { gte: 20, lte: 100 },
          }),
        }),
      );
    });

    it('should filter by city', async () => {
      const event = sampleEvent({ city: 'New York' });
      prisma.event.findMany.mockResolvedValue([event]);

      const result = await eventsService.search({ city: 'New York' });

      expect(result).toEqual([event]);
      expect(prisma.event.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            city: { contains: 'New York', mode: 'insensitive' },
          }),
        }),
      );
    });

    it('should apply multiple filters simultaneously', async () => {
      const event = sampleEvent({
        name: 'Jazz Night',
        city: 'Chicago',
        category: 'CONCERT',
        ticketPrice: 75.0,
      });
      prisma.event.findMany.mockResolvedValue([event]);

      const result = await eventsService.search({
        name: 'jazz',
        city: 'Chicago',
        category: 'CONCERT',
        minPrice: 50,
        maxPrice: 100,
      });

      expect(result).toEqual([event]);
      const call = prisma.event.findMany.mock.calls[0]?.[0];
      expect(call?.where).toEqual(
        expect.objectContaining({
          name: { contains: 'jazz', mode: 'insensitive' },
          city: { contains: 'Chicago', mode: 'insensitive' },
          category: 'CONCERT',
          ticketPrice: { gte: 50, lte: 100 },
        }),
      );
    });
  });

  // ----------------------------------------------------------------
  // Location-Based Event Suggestions (findForDashboard)
  // Requirements: 8.1, 8.2, 8.3, 8.4, 8.5
  // ----------------------------------------------------------------
  describe('findForDashboard', () => {
    const futureDate = new Date(Date.now() + 86_400_000); // tomorrow

    const nyEvent1 = sampleEvent({
      id: 'ny-1',
      name: 'NY Concert',
      city: 'New York',
      dateTime: futureDate,
    });
    const nyEvent2 = sampleEvent({
      id: 'ny-2',
      name: 'NY Theatre',
      city: 'New York',
      dateTime: futureDate,
    });
    const chicagoEvent = sampleEvent({
      id: 'chi-1',
      name: 'Chicago Jazz',
      city: 'Chicago',
      dateTime: futureDate,
    });
    const laEvent = sampleEvent({
      id: 'la-1',
      name: 'LA Sports',
      city: 'Los Angeles',
      dateTime: futureDate,
    });

    it('should return events with preferred city events appearing first', async () => {
      prisma.event.findMany.mockResolvedValue([
        chicagoEvent,
        nyEvent1,
        laEvent,
        nyEvent2,
      ]);

      const result = await eventsService.findForDashboard('New York');

      // NY events must come before non-NY events
      const nyIndexes = result
        .map((e: any, i: number) => (e.city === 'New York' ? i : -1))
        .filter((i: number) => i >= 0);
      const otherIndexes = result
        .map((e: any, i: number) => (e.city !== 'New York' ? i : -1))
        .filter((i: number) => i >= 0);

      expect(nyIndexes.length).toBe(2);
      expect(otherIndexes.length).toBe(2);
      expect(Math.max(...nyIndexes)).toBeLessThan(Math.min(...otherIndexes));
    });

    it('should still include events from other cities after preferred city events', async () => {
      prisma.event.findMany.mockResolvedValue([
        chicagoEvent,
        nyEvent1,
        laEvent,
      ]);

      const result = await eventsService.findForDashboard('New York');

      expect(result).toHaveLength(3);
      // All events are present
      const cities = result.map((e: any) => e.city);
      expect(cities).toContain('New York');
      expect(cities).toContain('Chicago');
      expect(cities).toContain('Los Angeles');
    });

    it('should return all events without city-based prioritization when no preferred city is set', async () => {
      const allEvents = [chicagoEvent, nyEvent1, laEvent, nyEvent2];
      prisma.event.findMany.mockResolvedValue(allEvents);

      const result = await eventsService.findForDashboard();

      // No reordering — same order as returned by the database
      expect(result).toEqual(allEvents);
    });

    it('should update prioritization when the preferred city changes', async () => {
      const allEvents = [chicagoEvent, nyEvent1, laEvent, nyEvent2];
      prisma.event.findMany.mockResolvedValue(allEvents);

      // First call: prefer Chicago
      const chicagoFirst = await eventsService.findForDashboard('Chicago');
      expect(chicagoFirst[0].city).toBe('Chicago');

      // Second call: prefer Los Angeles
      prisma.event.findMany.mockResolvedValue(allEvents);
      const laFirst = await eventsService.findForDashboard('Los Angeles');
      expect(laFirst[0].city).toBe('Los Angeles');
    });

    it('should return all events normally when no events match the preferred city', async () => {
      const allEvents = [chicagoEvent, nyEvent1, laEvent];
      prisma.event.findMany.mockResolvedValue(allEvents);

      const result = await eventsService.findForDashboard('Miami');

      // All events returned, no crash, same count
      expect(result).toHaveLength(3);
      expect(result).toEqual(allEvents);
    });

    it('should only include future events', async () => {
      prisma.event.findMany.mockResolvedValue([nyEvent1, chicagoEvent]);

      await eventsService.findForDashboard('New York');

      expect(prisma.event.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            dateTime: { gt: expect.any(Date) },
          }),
        }),
      );
    });
  });

  // ----------------------------------------------------------------
  // Add Seats
  // ----------------------------------------------------------------
  describe('addSeats', () => {
    it('should increment seatsAvailable by the given amount', async () => {
      const existing = sampleEvent({ seatsAvailable: 100 });
      const updated = sampleEvent({ seatsAvailable: 150 });

      prisma.event.findUnique.mockResolvedValue(existing);
      prisma.event.update.mockResolvedValue(updated);

      const result = await eventsService.addSeats('event-uuid-1', 50);

      expect(result).toEqual(updated);
      expect(prisma.event.update).toHaveBeenCalledWith({
        where: { id: 'event-uuid-1' },
        data: { seatsAvailable: { increment: 50 } },
      });
    });

    it('should throw NotFoundException when event does not exist', async () => {
      prisma.event.findUnique.mockResolvedValue(null);

      await expect(
        eventsService.addSeats('nonexistent-id', 50),
      ).rejects.toThrow(NotFoundException);

      expect(prisma.event.update).not.toHaveBeenCalled();
    });
  });
});
