import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import {
  AdminBookingsController,
  BookingAvailabilityController,
  BookingsController,
  SpacesController,
} from './bookings.controller';
import { BookingsService } from './bookings.service';

@Module({
  imports: [PrismaModule],
  controllers: [
    SpacesController,
    BookingAvailabilityController,
    BookingsController,
    AdminBookingsController,
  ],
  providers: [BookingsService],
})
export class BookingsModule {}
