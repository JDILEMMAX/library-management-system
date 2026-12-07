import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BookingStatus, Prisma, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { validateBookingWindow } from './booking-rules';
import { CreateBookingDto } from './dto/create-booking.dto';

// Namespace for the per-space advisory lock, so it cannot collide with other lock users
const SPACE_LOCK_NAMESPACE = 5001;
const MAX_LIST = 200;
const TRANSACTION_OPTIONS = { maxWait: 10_000, timeout: 20_000 };

const spaceSummary = {
  select: { id: true, name: true, kind: true, floor: true, seats: true },
} satisfies Prisma.BookingInclude['space'];

const patronInclude = { space: spaceSummary } satisfies Prisma.BookingInclude;

const adminInclude = {
  space: spaceSummary,
  user: { select: { id: true, name: true, email: true } },
} satisfies Prisma.BookingInclude;

// The date column is a calendar day, so the API speaks plain YYYY-MM-DD
function present<T extends { date: Date }>(booking: T) {
  return { ...booking, date: booking.date.toISOString().slice(0, 10) };
}

@Injectable()
export class BookingsService {
  constructor(private readonly prisma: PrismaService) {}

  findSpaces() {
    return this.prisma.space.findMany({ orderBy: { id: 'asc' } });
  }

  async create(userId: number, dto: CreateBookingDto, now = new Date()) {
    const problem = validateBookingWindow(dto, now);
    if (problem) {
      throw new BadRequestException(problem);
    }
    const date = new Date(`${dto.date}T00:00:00.000Z`);

    const booking = await this.prisma.$transaction(async (tx) => {
      const space = await tx.space.findUnique({ where: { id: dto.spaceId } });
      if (!space) {
        throw new NotFoundException(`Space ${dto.spaceId} not found`);
      }

      // Two patrons submitting at the same instant would both pass the check below.
      // The lock makes concurrent requests for one space take turns. It is
      // released automatically when the transaction ends
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${SPACE_LOCK_NAMESPACE}::int, ${dto.spaceId}::int)`;

      // Two ranges overlap when the existing one starts before the new one ends
      // and ends after the new one starts. That also catches partial overlaps
      const conflict = await tx.booking.findFirst({
        where: {
          spaceId: dto.spaceId,
          date,
          status: BookingStatus.CONFIRMED,
          startTime: { lt: dto.endTime },
          endTime: { gt: dto.startTime },
        },
      });
      if (conflict) {
        throw new ConflictException(
          `${space.name} is already booked from ${conflict.startTime} to ${conflict.endTime} on ${dto.date}`,
        );
      }

      return tx.booking.create({
        data: {
          userId,
          spaceId: dto.spaceId,
          date,
          startTime: dto.startTime,
          endTime: dto.endTime,
        },
        include: patronInclude,
      });
    }, TRANSACTION_OPTIONS);

    return present(booking);
  }

  async findMine(userId: number) {
    const bookings = await this.prisma.booking.findMany({
      where: { userId },
      include: patronInclude,
      orderBy: [{ date: 'desc' }, { startTime: 'desc' }],
      take: MAX_LIST,
    });
    return bookings.map(present);
  }

  async findAll() {
    const bookings = await this.prisma.booking.findMany({
      include: adminInclude,
      orderBy: [{ date: 'desc' }, { startTime: 'desc' }],
      take: MAX_LIST,
    });
    return bookings.map(present);
  }

  /** A patron cancels their own booking. A librarian may cancel any. */
  async cancel(id: number, actor: { userId: number; role: Role }) {
    const booking = await this.prisma.booking.findUnique({ where: { id } });
    const allowed =
      booking && (actor.role === Role.LIBRARIAN || booking.userId === actor.userId);
    // Someone else's booking looks missing, so ids reveal nothing
    if (!booking || !allowed) {
      throw new NotFoundException(`Booking ${id} not found`);
    }

    // The status in the where clause means two cancels cannot both succeed
    const changed = await this.prisma.booking.updateMany({
      where: { id, status: BookingStatus.CONFIRMED },
      data: { status: BookingStatus.CANCELLED },
    });
    if (changed.count === 0) {
      throw new ConflictException('This booking is already cancelled');
    }

    const updated = await this.prisma.booking.findUniqueOrThrow({
      where: { id },
      include: adminInclude,
    });
    return present(updated);
  }
}
