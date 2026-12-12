import {
  Controller,
  Post,
  Get,
  Param,
  Body,
  Req,
  UseGuards,
} from '@nestjs/common';
import { BookingsService } from './bookings.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';

@Controller('api')
@UseGuards(JwtAuthGuard)
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Post('events/:id/book')
  book(
    @Param('id') eventId: string,
    @Req() req: any,
    @Body() body: { tierId: string; tickets: number },
  ) {
    return this.bookingsService.bookTickets(eventId, req.user.id, body.tierId, body.tickets);
  }

  @Get('bookings/me')
  findMyBookings(@Req() req: any) {
    return this.bookingsService.findUserBookings(req.user.id);
  }

  @Post('bookings/:id/cancel')
  cancel(@Param('id') bookingId: string, @Req() req: any) {
    return this.bookingsService.cancelBooking(bookingId, req.user.id);
  }
}
