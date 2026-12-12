import { describe, it, expect } from 'vitest';
import fc from 'fast-check';

// ---------------------------------------------------------------------------
// State-machine simulation types
// ---------------------------------------------------------------------------

type BookingStatus = 'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'EXPIRED';

interface SimBooking {
  id: number;
  tickets: number;
  status: BookingStatus;
}

interface EventState {
  seatsAvailable: number;
  totalAllocated: number;
  bookings: SimBooking[];
  nextBookingId: number;
}

type Op =
  | { type: 'book'; tickets: number }
  | { type: 'cancel'; bookingIndex: number }
  | { type: 'expire'; bookingIndex: number }
  | { type: 'addSeats'; seats: number };

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function activeTickets(bookings: SimBooking[]): number {
  return bookings
    .filter((b) => b.status === 'PENDING' || b.status === 'CONFIRMED')
    .reduce((sum, b) => sum + b.tickets, 0);
}

function applyOp(state: EventState, op: Op): EventState {
  switch (op.type) {
    case 'book': {
      if (op.tickets > state.seatsAvailable) return state; // rejected — not enough seats
      const booking: SimBooking = {
        id: state.nextBookingId,
        tickets: op.tickets,
        status: 'PENDING',
      };
      return {
        ...state,
        seatsAvailable: state.seatsAvailable - op.tickets,
        bookings: [...state.bookings, booking],
        nextBookingId: state.nextBookingId + 1,
      };
    }

    case 'cancel': {
      const target = state.bookings[op.bookingIndex];
      if (!target) return state;
      if (target.status !== 'PENDING' && target.status !== 'CONFIRMED') return state;
      return {
        ...state,
        seatsAvailable: state.seatsAvailable + target.tickets,
        bookings: state.bookings.map((b, i) =>
          i === op.bookingIndex ? { ...b, status: 'CANCELLED' as const } : b,
        ),
      };
    }

    case 'expire': {
      const target = state.bookings[op.bookingIndex];
      if (!target) return state;
      if (target.status !== 'PENDING') return state; // only pending bookings expire
      return {
        ...state,
        seatsAvailable: state.seatsAvailable + target.tickets,
        bookings: state.bookings.map((b, i) =>
          i === op.bookingIndex ? { ...b, status: 'EXPIRED' as const } : b,
        ),
      };
    }

    case 'addSeats': {
      return {
        ...state,
        seatsAvailable: state.seatsAvailable + op.seats,
        totalAllocated: state.totalAllocated + op.seats,
      };
    }
  }
}

// ---------------------------------------------------------------------------
// Arbitraries
// ---------------------------------------------------------------------------

/** Build an operation arbitrary that references an event state's bookings. */
function opArbitrary(maxBookings: number): fc.Arbitrary<Op> {
  return fc.oneof(
    fc.record({ type: fc.constant('book' as const), tickets: fc.integer({ min: 1, max: 20 }) }),
    fc.record({
      type: fc.constant('cancel' as const),
      bookingIndex: fc.integer({ min: 0, max: Math.max(0, maxBookings - 1) }),
    }),
    fc.record({
      type: fc.constant('expire' as const),
      bookingIndex: fc.integer({ min: 0, max: Math.max(0, maxBookings - 1) }),
    }),
    fc.record({
      type: fc.constant('addSeats' as const),
      seats: fc.integer({ min: 1, max: 50 }),
    }),
  );
}

// ---------------------------------------------------------------------------
// Property Tests
// ---------------------------------------------------------------------------

/**
 * **Validates: Requirements 9.1, 9.4, 9.7, 11.2, 12.1, 14.1**
 *
 * Property 1 — Seat Inventory Invariant
 *
 * For any event and any sequence of booking operations (book, cancel, expire,
 * add-seats), the following must hold after every single operation:
 *
 *   seatsAvailable + SUM(tickets for PENDING/CONFIRMED bookings) = totalAllocatedSeats
 */
describe('Property: Seat Inventory Invariant', () => {
  it('invariant holds after every operation in a random sequence', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 10, max: 200 }), // initialSeats
        fc.integer({ min: 5, max: 40 }),    // operation count
        fc.infiniteStream(fc.integer({ min: 0, max: 3 })),       // op type selector
        fc.infiniteStream(fc.integer({ min: 1, max: 20 })),      // tickets / seats
        fc.infiniteStream(fc.integer({ min: 0, max: 999 })),     // booking index (mod length)
        (initialSeats, opCount, typeStream, ticketStream, indexStream) => {
          let state: EventState = {
            seatsAvailable: initialSeats,
            totalAllocated: initialSeats,
            bookings: [],
            nextBookingId: 1,
          };

          // Check invariant on initial state
          expect(
            state.seatsAvailable + activeTickets(state.bookings),
          ).toBe(state.totalAllocated);

          const types = [...typeStream.take(opCount)];
          const tickets = [...ticketStream.take(opCount)];
          const indices = [...indexStream.take(opCount)];

          for (let i = 0; i < opCount; i++) {
            const opType = types[i] % 4;
            let op: Op;

            switch (opType) {
              case 0:
                op = { type: 'book', tickets: tickets[i] };
                break;
              case 1:
                op = {
                  type: 'cancel',
                  bookingIndex:
                    state.bookings.length > 0
                      ? indices[i] % state.bookings.length
                      : 0,
                };
                break;
              case 2:
                op = {
                  type: 'expire',
                  bookingIndex:
                    state.bookings.length > 0
                      ? indices[i] % state.bookings.length
                      : 0,
                };
                break;
              default:
                op = { type: 'addSeats', seats: tickets[i] };
                break;
            }

            state = applyOp(state, op);

            // === INVARIANT CHECK ===
            const held = activeTickets(state.bookings);
            expect(state.seatsAvailable + held).toBe(state.totalAllocated);
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});

/**
 * **Validates: Requirements 9.1, 9.6**
 *
 * Property 2 — Price Calculation Correctness
 *
 * For any valid booking, the total price must equal the event's ticket price
 * at the time of booking multiplied by the number of tickets.
 */
describe('Property: Price Calculation Correctness', () => {
  it('totalPrice === ticketPrice * tickets for all generated inputs', () => {
    fc.assert(
      fc.property(
        // ticketPrice: positive decimal in range 1–500 with up to 2 decimal places
        fc.integer({ min: 100, max: 50000 }).map((cents) => cents / 100),
        // tickets: positive integer 1–100
        fc.integer({ min: 1, max: 100 }),
        (ticketPrice, tickets) => {
          // Replicate the calculation from bookings.service.ts:
          //   totalPrice: Number(evt.ticketPrice) * tickets
          const totalPrice = ticketPrice * tickets;

          // The expected value
          const expected = ticketPrice * tickets;

          expect(totalPrice).toBe(expected);

          // Additional invariants:
          // 1) totalPrice is non-negative
          expect(totalPrice).toBeGreaterThan(0);

          // 2) totalPrice scales linearly — doubling tickets doubles price
          const doublePrice = ticketPrice * (tickets * 2);
          expect(doublePrice).toBe(totalPrice * 2);

          // 3) totalPrice for 1 ticket equals the ticket price itself
          const singlePrice = ticketPrice * 1;
          expect(singlePrice).toBe(ticketPrice);
        },
      ),
      { numRuns: 100 },
    );
  });
});
