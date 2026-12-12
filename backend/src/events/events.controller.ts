import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { EventsService } from './events.service.js';
import { CreateEventDto } from './dto/create-event.dto.js';
import { UpdateEventDto } from './dto/update-event.dto.js';
import { SearchEventDto } from './dto/search-event.dto.js';
import { AddSeatsDto } from './dto/add-seats.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';

@Controller('api/events')
@UseGuards(JwtAuthGuard, RolesGuard)
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Post()
  @Roles('ADMIN')
  create(@Body() createEventDto: CreateEventDto) {
    return this.eventsService.create(createEventDto);
  }

  @Get()
  findUpcoming() {
    return this.eventsService.findUpcoming();
  }

  @Get('dashboard')
  dashboard(@Query('city') city?: string) {
    return this.eventsService.findForDashboard(city);
  }

  @Get('search')
  search(@Query() searchDto: SearchEventDto) {
    return this.eventsService.search(searchDto);
  }

  @Put(':id')
  @Roles('ADMIN')
  update(@Param('id') id: string, @Body() updateEventDto: UpdateEventDto) {
    return this.eventsService.update(id, updateEventDto);
  }

  @Delete(':id')
  @Roles('ADMIN')
  remove(@Param('id') id: string) {
    return this.eventsService.remove(id);
  }

  @Post(':id/add-seats')
  @Roles('ADMIN')
  addSeats(@Param('id') id: string, @Body() addSeatsDto: AddSeatsDto) {
    return this.eventsService.addSeats(id, addSeatsDto.tierId, addSeatsDto.seats);
  }
}
