import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '../auth/authenticated-user';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ParseIdPipe } from '../common/parse-id.pipe';
import { BookingsService } from './bookings.service';
import { CreateBookingDto } from './dto/create-booking.dto';
import { QueryAvailabilityDto } from './dto/query-availability.dto';

// The room list is public so the booking form can render before sign in
@Controller('spaces')
export class SpacesController {
  constructor(private readonly bookings: BookingsService) {}

  @Get()
  findAll() {
    return this.bookings.findSpaces();
  }
}

// Public like the room list: it returns booked time ranges only and nothing about who
// holds them. Declared before BookingsController so the path is never read as an id
@Controller('bookings')
export class BookingAvailabilityController {
  constructor(private readonly bookings: BookingsService) {}

  @Get('availability')
  availability(@Query() query: QueryAvailabilityDto) {
    return this.bookings.findAvailability(query);
  }
}

// Patron routes: every booking is scoped to the signed in user
@Controller('bookings')
@UseGuards(JwtAuthGuard)
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Post()
  create(@Req() req: AuthenticatedRequest, @Body() dto: CreateBookingDto) {
    return this.bookings.create(req.user.userId, dto);
  }

  @Get()
  findMine(@Req() req: AuthenticatedRequest) {
    return this.bookings.findMine(req.user.userId);
  }

  @Patch(':id/cancel')
  cancel(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIdPipe) id: number,
  ) {
    return this.bookings.cancel(id, req.user);
  }
}

@Controller('admin/bookings')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.LIBRARIAN)
export class AdminBookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Get()
  findAll() {
    return this.bookings.findAll();
  }

  @Patch(':id/cancel')
  cancel(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIdPipe) id: number,
  ) {
    return this.bookings.cancel(id, req.user);
  }
}
