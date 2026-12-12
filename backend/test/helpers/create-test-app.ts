import { randomUUID } from 'node:crypto';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { JwtModule } from '@nestjs/jwt';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { PaymentsService } from '../../src/payments/payments.service.js';
import { PrismaModule } from '../../src/prisma/prisma.module.js';
import { AuthController } from '../../src/auth/auth.controller.js';
import { AuthService } from '../../src/auth/auth.service.js';
import { JwtStrategy } from '../../src/auth/strategies/jwt.strategy.js';
import { EventsModule } from '../../src/events/events.module.js';
import { BookingsModule } from '../../src/bookings/bookings.module.js';
import { PaymentsModule } from '../../src/payments/payments.module.js';

const TEST_JWT_SECRET = 'e2e-test-secret';

// Set env BEFORE JwtStrategy is ever instantiated.
// This ensures the strategy's secretOrKey matches the JwtModule signing secret.
process.env.JWT_SECRET = TEST_JWT_SECRET;

export interface MockStore {
  users: Map<string, any>;
  events: Map<string, any>;
  bookings: Map<string, any>;
}

export function createMockPrismaService() {
  const store: MockStore = {
    users: new Map(),
    events: new Map(),
    bookings: new Map(),
  };

  const mock: any = {
    _store: store,

    user: {
      findUnique: vi.fn().mockImplementation(({ where }: any) => {
        if (where.email) {
          for (const u of store.users.values()) {
            if (u.email === where.email) return Promise.resolve(u);
          }
          return Promise.resolve(null);
        }
        return Promise.resolve(store.users.get(where.id) ?? null);
      }),
      create: vi.fn().mockImplementation(({ data }: any) => {
        const user = {
          id: randomUUID(),
          ...data,
          role: data.role ?? 'USER',
          preferredCity: data.preferredCity ?? null,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        store.users.set(user.id, user);
        return Promise.resolve(user);
      }),
      update: vi.fn().mockImplementation(({ where, data }: any) => {
        const user = store.users.get(where.id);
        if (user) Object.assign(user, data, { updatedAt: new Date() });
        return Promise.resolve(user ? { ...user } : null);
      }),
    },

    event: {
      findUnique: vi.fn().mockImplementation(({ where }: any) => {
        if (where.eventCode) {
          for (const e of store.events.values()) {
            if (e.eventCode === where.eventCode) return Promise.resolve(e);
          }
          return Promise.resolve(null);
        }
        return Promise.resolve(store.events.get(where.id) ?? null);
      }),
      create: vi.fn().mockImplementation(({ data }: any) => {
        const event = {
          id: randomUUID(),
          ...data,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        store.events.set(event.id, event);
        return Promise.resolve({ ...event });
      }),
      update: vi.fn().mockImplementation(({ where, data }: any) => {
        const event = store.events.get(where.id);
        if (!event) return Promise.resolve(null);

        // Handle Prisma-style increment/decrement for seatsAvailable
        if (data.seatsAvailable && typeof data.seatsAvailable === 'object') {
          if ('increment' in data.seatsAvailable) {
            event.seatsAvailable += data.seatsAvailable.increment;
          } else if ('decrement' in data.seatsAvailable) {
            event.seatsAvailable -= data.seatsAvailable.decrement;
          }
          const { seatsAvailable: _, ...rest } = data;
          Object.assign(event, rest, { updatedAt: new Date() });
        } else {
          Object.assign(event, data, { updatedAt: new Date() });
        }

        return Promise.resolve({ ...event });
      }),
      delete: vi.fn().mockImplementation(({ where }: any) => {
        const event = store.events.get(where.id);
        store.events.delete(where.id);
        return Promise.resolve(event ? { ...event } : null);
      }),
      findMany: vi.fn().mockImplementation((args?: any) => {
        let results = [...store.events.values()];
        const where = args?.where;

        if (where?.dateTime?.gt) {
          const cutoff = new Date(where.dateTime.gt);
          results = results.filter(
            (e: any) => new Date(e.dateTime) > cutoff,
          );
        }

        const orderBy = args?.orderBy;
        if (orderBy?.dateTime === 'asc') {
          results.sort(
            (a: any, b: any) =>
              new Date(a.dateTime).getTime() - new Date(b.dateTime).getTime(),
          );
        }

        return Promise.resolve(results);
      }),
    },

    booking: {
      create: vi.fn().mockImplementation(({ data }: any) => {
        const booking = {
          id: randomUUID(),
          ...data,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        store.bookings.set(booking.id, booking);
        return Promise.resolve({ ...booking });
      }),
      findUnique: vi.fn().mockImplementation(({ where, include }: any) => {
        const booking = store.bookings.get(where.id);
        if (!booking) return Promise.resolve(null);

        if (include?.event) {
          return Promise.resolve({
            ...booking,
            event: store.events.get(booking.eventId)
              ? { ...store.events.get(booking.eventId) }
              : undefined,
          });
        }
        return Promise.resolve({ ...booking });
      }),
      findMany: vi.fn().mockImplementation((args?: any) => {
        let results = [...store.bookings.values()];
        const where = args?.where;

        if (where?.userId) {
          results = results.filter((b: any) => b.userId === where.userId);
        }
        if (where?.status) {
          results = results.filter((b: any) => b.status === where.status);
        }
        if (where?.holdExpiresAt?.lt) {
          const cutoff = new Date(where.holdExpiresAt.lt);
          results = results.filter(
            (b: any) => new Date(b.holdExpiresAt) < cutoff,
          );
        }

        if (args?.include?.event) {
          results = results.map((b: any) => ({
            ...b,
            event: store.events.get(b.eventId)
              ? { ...store.events.get(b.eventId) }
              : undefined,
          }));
        }

        return Promise.resolve(results);
      }),
      update: vi.fn().mockImplementation(({ where, data }: any) => {
        const booking = store.bookings.get(where.id);
        if (!booking) return Promise.resolve(null);
        Object.assign(booking, data, { updatedAt: new Date() });
        return Promise.resolve({ ...booking });
      }),
    },

    // $transaction passes the mock itself as the transaction client
    $transaction: vi.fn().mockImplementation(async (fn: any) => {
      return fn(mock);
    }),

    // Handle tagged template: tx.$queryRaw`SELECT * FROM "Event" WHERE id = ${eventId} FOR UPDATE`
    $queryRaw: vi
      .fn()
      .mockImplementation(
        (_strings: TemplateStringsArray, ...values: any[]) => {
          const eventId = values[0];
          const event = store.events.get(eventId);
          return Promise.resolve(event ? [{ ...event }] : []);
        },
      ),

    $connect: vi.fn().mockResolvedValue(undefined),
    $disconnect: vi.fn().mockResolvedValue(undefined),
    onModuleInit: vi.fn().mockResolvedValue(undefined),
    onModuleDestroy: vi.fn().mockResolvedValue(undefined),
  };

  return mock;
}

export function createMockPaymentsService(store?: MockStore) {
  return {
    createCheckoutSession: vi
      .fn()
      .mockResolvedValue('https://checkout.stripe.com/test-session'),
    handleWebhook: vi.fn().mockImplementation(async () => {
      if (store) {
        for (const booking of store.bookings.values()) {
          if (booking.status === 'PENDING') {
            booking.status = 'CONFIRMED';
            break;
          }
        }
      }
    }),
  };
}

/**
 * Creates a NestJS test app with mocked PrismaService and PaymentsService.
 *
 * We build the auth layer manually (instead of importing AuthModule) so the
 * JwtModule signing secret and JwtStrategy verification secret are guaranteed
 * to match.  AuthModule's JwtModule.register() captures the env var at import
 * time which may differ from the value at compile time.
 */
export async function createTestApp(
  mockPrisma: any,
  mockPayments: any,
): Promise<INestApplication> {
  const moduleFixture: TestingModule = await Test.createTestingModule({
    imports: [
      PrismaModule,
      PassportModule,
      JwtModule.register({
        secret: TEST_JWT_SECRET,
        signOptions: { expiresIn: '24h' },
      }),
      EventsModule,
      BookingsModule,
      PaymentsModule,
    ],
    controllers: [AuthController],
    providers: [AuthService, JwtStrategy],
  })
    .overrideProvider(PrismaService)
    .useValue(mockPrisma)
    .overrideProvider(PaymentsService)
    .useValue(mockPayments)
    .compile();

  const app: INestApplication = moduleFixture.createNestApplication({
    rawBody: true,
  });
  await app.init();

  return app;
}
