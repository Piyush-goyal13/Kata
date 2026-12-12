import { Test, TestingModule } from '@nestjs/testing';
import { Reflector } from '@nestjs/core';
import { EventsController } from './events.controller.js';
import { EventsService } from './events.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { ROLES_KEY } from '../auth/decorators/roles.decorator.js';

describe('EventsController', () => {
  let controller: EventsController;
  let eventsService: {
    create: ReturnType<typeof vi.fn>;
    findUpcoming: ReturnType<typeof vi.fn>;
    search: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    remove: ReturnType<typeof vi.fn>;
    addSeats: ReturnType<typeof vi.fn>;
    findForDashboard: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    eventsService = {
      create: vi.fn(),
      findUpcoming: vi.fn(),
      search: vi.fn(),
      update: vi.fn(),
      remove: vi.fn(),
      addSeats: vi.fn(),
      findForDashboard: vi.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [EventsController],
      providers: [
        { provide: EventsService, useValue: eventsService },
        Reflector,
      ],
    }).compile();

    controller = module.get<EventsController>(EventsController);
  });

  // Helper to build a sample event object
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

  // ------------------------------------------------------------------
  // Guard metadata checks
  // ------------------------------------------------------------------
  describe('Guards', () => {
    it('should have JwtAuthGuard applied at the controller level', () => {
      const guards = Reflect.getMetadata('__guards__', EventsController);
      expect(guards).toBeDefined();
      const guardClasses = guards.map((g: any) => g);
      expect(guardClasses).toContain(JwtAuthGuard);
    });

    it('should have RolesGuard applied at the controller level', () => {
      const guards = Reflect.getMetadata('__guards__', EventsController);
      expect(guards).toBeDefined();
      const guardClasses = guards.map((g: any) => g);
      expect(guardClasses).toContain(RolesGuard);
    });

    it('should require ADMIN role on create endpoint', () => {
      const roles = Reflect.getMetadata(
        ROLES_KEY,
        controller.create,
      );
      expect(roles).toContain('ADMIN');
    });

    it('should require ADMIN role on update endpoint', () => {
      const roles = Reflect.getMetadata(
        ROLES_KEY,
        controller.update,
      );
      expect(roles).toContain('ADMIN');
    });

    it('should require ADMIN role on remove endpoint', () => {
      const roles = Reflect.getMetadata(
        ROLES_KEY,
        controller.remove,
      );
      expect(roles).toContain('ADMIN');
    });

    it('should require ADMIN role on addSeats endpoint', () => {
      const roles = Reflect.getMetadata(
        ROLES_KEY,
        controller.addSeats,
      );
      expect(roles).toContain('ADMIN');
    });
  });

  // ------------------------------------------------------------------
  // POST /api/events
  // ------------------------------------------------------------------
  describe('POST /api/events (create)', () => {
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

    it('should call eventsService.create with the DTO and return the created event', async () => {
      const created = sampleEvent();
      eventsService.create.mockResolvedValue(created);

      const result = await controller.create(createDto);

      expect(eventsService.create).toHaveBeenCalledWith(createDto);
      expect(result).toEqual(created);
    });

    it('should return an event with all expected fields', async () => {
      const created = sampleEvent();
      eventsService.create.mockResolvedValue(created);

      const result = await controller.create(createDto);

      expect(result).toHaveProperty('id');
      expect(result).toHaveProperty('eventCode', 'EVT-001');
      expect(result).toHaveProperty('name', 'Summer Concert');
      expect(result).toHaveProperty('venue', 'Central Park');
      expect(result).toHaveProperty('city', 'New York');
      expect(result).toHaveProperty('category', 'CONCERT');
      expect(result).toHaveProperty('ticketPrice', 50.0);
      expect(result).toHaveProperty('seatsAvailable', 100);
    });
  });

  // ------------------------------------------------------------------
  // GET /api/events
  // ------------------------------------------------------------------
  describe('GET /api/events (findUpcoming)', () => {
    it('should call eventsService.findUpcoming and return the list', async () => {
      const events = [
        sampleEvent(),
        sampleEvent({ id: 'event-uuid-2', eventCode: 'EVT-002', name: 'Jazz Night' }),
      ];
      eventsService.findUpcoming.mockResolvedValue(events);

      const result = await controller.findUpcoming();

      expect(eventsService.findUpcoming).toHaveBeenCalled();
      expect(result).toEqual(events);
      expect(result).toHaveLength(2);
    });

    it('should return an empty array when there are no upcoming events', async () => {
      eventsService.findUpcoming.mockResolvedValue([]);

      const result = await controller.findUpcoming();

      expect(result).toEqual([]);
    });
  });

  // ------------------------------------------------------------------
  // GET /api/events/search
  // ------------------------------------------------------------------
  describe('GET /api/events/search (search)', () => {
    it('should call eventsService.search with query params and return matching events', async () => {
      const searchQuery = { name: 'concert', city: 'New York' };
      const events = [sampleEvent()];
      eventsService.search.mockResolvedValue(events);

      const result = await controller.search(searchQuery);

      expect(eventsService.search).toHaveBeenCalledWith(searchQuery);
      expect(result).toEqual(events);
    });

    it('should return an empty array when no events match', async () => {
      const searchQuery = { name: 'nonexistent' };
      eventsService.search.mockResolvedValue([]);

      const result = await controller.search(searchQuery);

      expect(eventsService.search).toHaveBeenCalledWith(searchQuery);
      expect(result).toEqual([]);
    });

    it('should pass multiple filter parameters to the service', async () => {
      const searchQuery = {
        name: 'jazz',
        city: 'Chicago',
        category: 'CONCERT',
        minPrice: 20,
        maxPrice: 100,
      };
      eventsService.search.mockResolvedValue([]);

      await controller.search(searchQuery);

      expect(eventsService.search).toHaveBeenCalledWith(searchQuery);
    });
  });

  // ------------------------------------------------------------------
  // GET /api/events/dashboard
  // ------------------------------------------------------------------
  describe('GET /api/events/dashboard (dashboard)', () => {
    it('should call eventsService.findForDashboard with the city query param', async () => {
      const events = [sampleEvent()];
      eventsService.findForDashboard.mockResolvedValue(events);

      const result = await controller.dashboard('New York');

      expect(eventsService.findForDashboard).toHaveBeenCalledWith('New York');
      expect(result).toEqual(events);
    });

    it('should call eventsService.findForDashboard with undefined when no city is provided', async () => {
      const events = [sampleEvent(), sampleEvent({ id: 'event-uuid-2' })];
      eventsService.findForDashboard.mockResolvedValue(events);

      const result = await controller.dashboard(undefined);

      expect(eventsService.findForDashboard).toHaveBeenCalledWith(undefined);
      expect(result).toEqual(events);
    });

    it('should return an empty array when there are no events', async () => {
      eventsService.findForDashboard.mockResolvedValue([]);

      const result = await controller.dashboard('Boston');

      expect(result).toEqual([]);
    });
  });

  // ------------------------------------------------------------------
  // PUT /api/events/:id
  // ------------------------------------------------------------------
  describe('PUT /api/events/:id (update)', () => {
    const eventId = 'event-uuid-1';
    const updateDto = { name: 'Winter Concert', venue: 'Madison Square Garden' };

    it('should call eventsService.update with id and dto, and return the updated event', async () => {
      const updated = sampleEvent({
        name: 'Winter Concert',
        venue: 'Madison Square Garden',
      });
      eventsService.update.mockResolvedValue(updated);

      const result = await controller.update(eventId, updateDto);

      expect(eventsService.update).toHaveBeenCalledWith(eventId, updateDto);
      expect(result).toEqual(updated);
    });

    it('should propagate NotFoundException from the service', async () => {
      const { NotFoundException } = await import('@nestjs/common');
      eventsService.update.mockRejectedValue(
        new NotFoundException('Event not found'),
      );

      await expect(controller.update('nonexistent-id', updateDto)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  // ------------------------------------------------------------------
  // DELETE /api/events/:id
  // ------------------------------------------------------------------
  describe('DELETE /api/events/:id (remove)', () => {
    it('should call eventsService.remove with the id and return success', async () => {
      const deleteResult = { message: 'Event deleted successfully' };
      eventsService.remove.mockResolvedValue(deleteResult);

      const result = await controller.remove('event-uuid-1');

      expect(eventsService.remove).toHaveBeenCalledWith('event-uuid-1');
      expect(result).toEqual(deleteResult);
    });

    it('should propagate NotFoundException from the service', async () => {
      const { NotFoundException } = await import('@nestjs/common');
      eventsService.remove.mockRejectedValue(
        new NotFoundException('Event not found'),
      );

      await expect(controller.remove('nonexistent-id')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  // ------------------------------------------------------------------
  // POST /api/events/:id/add-seats
  // ------------------------------------------------------------------
  describe('POST /api/events/:id/add-seats (addSeats)', () => {
    it('should call eventsService.addSeats with id and seat count, and return updated event', async () => {
      const updated = sampleEvent({ seatsAvailable: 150 });
      eventsService.addSeats.mockResolvedValue(updated);

      const result = await controller.addSeats('event-uuid-1', { seats: 50 });

      expect(eventsService.addSeats).toHaveBeenCalledWith('event-uuid-1', 50);
      expect(result).toEqual(updated);
      expect(result.seatsAvailable).toBe(150);
    });

    it('should propagate NotFoundException from the service', async () => {
      const { NotFoundException } = await import('@nestjs/common');
      eventsService.addSeats.mockRejectedValue(
        new NotFoundException('Event not found'),
      );

      await expect(
        controller.addSeats('nonexistent-id', { seats: 50 }),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
