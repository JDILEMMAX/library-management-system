import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { BookingStatus, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { BookingsService } from './bookings.service';

const NOW = new Date('2026-12-10T10:00:00.000Z');

describe('BookingsService', () => {
  let service: BookingsService;

  const prisma = {
    space: { findMany: jest.fn(), findUnique: jest.fn() },
    booking: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      create: jest.fn(),
      updateMany: jest.fn(),
    },
    $executeRaw: jest.fn(),
    $transaction: jest.fn(),
  };

  const dto = {
    spaceId: 3,
    date: '2026-12-12',
    startTime: '14:00',
    endTime: '15:30',
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    prisma.$transaction.mockImplementation((work: (tx: unknown) => unknown) =>
      work(prisma),
    );
    prisma.$executeRaw.mockResolvedValue(1);
    prisma.space.findUnique.mockResolvedValue({
      id: 3,
      name: 'Collaboration Pod',
    });
    prisma.booking.findFirst.mockResolvedValue(null);
    prisma.booking.create.mockImplementation(
      ({ data }: { data: { date: Date } }) =>
        Promise.resolve({ id: 11, ...data }),
    );

    const module = await Test.createTestingModule({
      providers: [
        BookingsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();
    service = module.get(BookingsService);
  });

  describe('findSpaces', () => {
    it('lists the rooms in id order', async () => {
      prisma.space.findMany.mockResolvedValue([]);
      await service.findSpaces();
      expect(prisma.space.findMany).toHaveBeenCalledWith({
        orderBy: { id: 'asc' },
      });
    });
  });

  describe('create', () => {
    it('saves a booking when nothing overlaps and returns a plain date', async () => {
      const booking = await service.create(2, dto, NOW);

      expect(prisma.booking.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: {
            userId: 2,
            spaceId: 3,
            date: new Date('2026-12-12T00:00:00.000Z'),
            startTime: '14:00',
            endTime: '15:30',
          },
        }),
      );
      expect(booking.date).toBe('2026-12-12');
    });

    it('checks only CONFIRMED bookings for the same space and day with the two sided overlap rule', async () => {
      await service.create(2, dto, NOW);

      expect(prisma.booking.findFirst).toHaveBeenCalledWith({
        where: {
          spaceId: 3,
          date: new Date('2026-12-12T00:00:00.000Z'),
          status: BookingStatus.CONFIRMED,
          startTime: { lt: '15:30' },
          endTime: { gt: '14:00' },
        },
      });
    });

    it('takes the per space lock before it looks for a conflict', async () => {
      const order: string[] = [];
      prisma.$executeRaw.mockImplementation(() => {
        order.push('lock');
        return Promise.resolve(1);
      });
      prisma.booking.findFirst.mockImplementation(() => {
        order.push('check');
        return Promise.resolve(null);
      });

      await service.create(2, dto, NOW);

      expect(order).toEqual(['lock', 'check']);
    });

    it('answers 409 and names the clashing slot on overlap', async () => {
      prisma.booking.findFirst.mockResolvedValue({
        startTime: '13:00',
        endTime: '14:30',
      });

      const attempt = service.create(2, dto, NOW);

      await expect(attempt).rejects.toBeInstanceOf(ConflictException);
      await expect(attempt).rejects.toThrow(
        'Collaboration Pod is already booked from 13:00 to 14:30 on 2026-12-12',
      );
      expect(prisma.booking.create).not.toHaveBeenCalled();
    });

    it('answers 404 for an unknown space without touching bookings', async () => {
      prisma.space.findUnique.mockResolvedValue(null);
      await expect(service.create(2, dto, NOW)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(prisma.booking.findFirst).not.toHaveBeenCalled();
    });

    it('rejects an invalid window before opening a transaction', async () => {
      await expect(
        service.create(
          2,
          { ...dto, startTime: '16:00', endTime: '15:00' },
          NOW,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('rejects a booking in the past', async () => {
      await expect(
        service.create(2, { ...dto, date: '2026-11-01' }, NOW),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('listings', () => {
    it('scopes the patron history to the signed in user and formats the date', async () => {
      prisma.booking.findMany.mockResolvedValue([
        { id: 1, date: new Date('2026-12-12T00:00:00.000Z') },
      ]);

      const result = await service.findMine(2);

      expect(prisma.booking.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: 2 } }),
      );
      expect(result[0].date).toBe('2026-12-12');
    });

    it('lets the admin list span every user', async () => {
      prisma.booking.findMany.mockResolvedValue([]);
      await service.findAll();
      expect(prisma.booking.findMany).toHaveBeenCalledWith(
        expect.not.objectContaining({ where: expect.anything() }),
      );
    });
  });

  describe('cancel', () => {
    const own = { id: 5, userId: 2 };

    beforeEach(() => {
      prisma.booking.findUnique.mockResolvedValue(own);
      prisma.booking.updateMany.mockResolvedValue({ count: 1 });
      prisma.booking.findUniqueOrThrow.mockResolvedValue({
        ...own,
        date: new Date('2026-12-12T00:00:00.000Z'),
        status: BookingStatus.CANCELLED,
      });
    });

    it('lets a patron cancel their own booking', async () => {
      const result = await service.cancel(5, { userId: 2, role: Role.PATRON });
      expect(prisma.booking.updateMany).toHaveBeenCalledWith({
        where: { id: 5, status: BookingStatus.CONFIRMED },
        data: { status: BookingStatus.CANCELLED },
      });
      expect(result.status).toBe(BookingStatus.CANCELLED);
    });

    it("hides another patron's booking behind a 404", async () => {
      await expect(
        service.cancel(5, { userId: 3, role: Role.PATRON }),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.booking.updateMany).not.toHaveBeenCalled();
    });

    it('lets a librarian cancel anyone', async () => {
      await service.cancel(5, { userId: 1, role: Role.LIBRARIAN });
      expect(prisma.booking.updateMany).toHaveBeenCalled();
    });

    it('answers 409 when it is already cancelled', async () => {
      prisma.booking.updateMany.mockResolvedValue({ count: 0 });
      await expect(
        service.cancel(5, { userId: 2, role: Role.PATRON }),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('findAvailability', () => {
    it('returns only date and time ranges for the seven day window', async () => {
      prisma.space.findUnique.mockResolvedValue({ id: 3 });
      prisma.booking.findMany.mockResolvedValue([
        {
          date: new Date('2026-12-14T00:00:00.000Z'),
          startTime: '09:00',
          endTime: '10:30',
        },
      ]);

      const result = await service.findAvailability({
        spaceId: 3,
        weekStart: '2026-12-14',
      });

      expect(result).toEqual({
        spaceId: 3,
        weekStart: '2026-12-14',
        weekEnd: '2026-12-20',
        slots: [{ date: '2026-12-14', startTime: '09:00', endTime: '10:30' }],
      });
      expect(prisma.booking.findMany).toHaveBeenCalledWith({
        where: {
          spaceId: 3,
          status: BookingStatus.CONFIRMED,
          date: {
            gte: new Date('2026-12-14T00:00:00.000Z'),
            lte: new Date('2026-12-20T00:00:00.000Z'),
          },
        },
        select: { date: true, startTime: true, endTime: true },
        orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
      });
    });

    it('never selects or returns patron fields even if a row carries them', async () => {
      prisma.space.findUnique.mockResolvedValue({ id: 3 });
      prisma.booking.findMany.mockResolvedValue([
        {
          date: new Date('2026-12-15T00:00:00.000Z'),
          startTime: '12:00',
          endTime: '13:00',
        },
      ]);

      const result = await service.findAvailability({
        spaceId: 3,
        weekStart: '2026-12-14',
      });

      const query = prisma.booking.findMany.mock.calls[0] as [
        { select: Record<string, boolean> },
      ];
      expect(Object.keys(query[0].select).sort()).toEqual([
        'date',
        'endTime',
        'startTime',
      ]);
      expect(Object.keys(result.slots[0]).sort()).toEqual([
        'date',
        'endTime',
        'startTime',
      ]);
    });

    it('crosses a month boundary correctly', async () => {
      prisma.space.findUnique.mockResolvedValue({ id: 3 });
      prisma.booking.findMany.mockResolvedValue([]);

      const result = await service.findAvailability({
        spaceId: 3,
        weekStart: '2026-12-28',
      });

      expect(result.weekEnd).toBe('2027-01-03');
      expect(result.slots).toEqual([]);
    });

    it('answers 400 for an impossible date without querying', async () => {
      await expect(
        service.findAvailability({ spaceId: 3, weekStart: '2026-02-30' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.space.findUnique).not.toHaveBeenCalled();
    });

    it('answers 404 for an unknown space', async () => {
      prisma.space.findUnique.mockResolvedValue(null);

      await expect(
        service.findAvailability({ spaceId: 99, weekStart: '2026-12-14' }),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.booking.findMany).not.toHaveBeenCalled();
    });
  });
});
