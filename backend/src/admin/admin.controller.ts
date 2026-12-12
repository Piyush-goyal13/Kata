import {
  Controller,
  Get,
  Post,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { AdminService } from './admin.service.js';

@Controller('api/admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('stats')
  async getDashboardStats() {
    return this.adminService.getDashboardStats();
  }

  @Get('bookings')
  async getAllBookings(
    @Query('search') search?: string,
    @Query('status') status?: string,
  ) {
    return this.adminService.getAllBookings(search, status);
  }

  @Post('bookings/:id/cancel')
  async cancelBooking(@Param('id') bookingId: string) {
    return this.adminService.cancelBooking(bookingId);
  }

  @Get('users')
  async getAllUsers(@Query('search') search?: string) {
    return this.adminService.getAllUsers(search);
  }

  @Post('users/:id/toggle-block')
  async toggleBlockUser(@Param('id') userId: string) {
    return this.adminService.toggleBlockUser(userId);
  }
}
