import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { BooksService } from './books.service';

const prismaError = (code: string) =>
  new Prisma.PrismaClientKnownRequestError('boom', {
    code,
    clientVersion: 'test',
  });

describe('BooksService', () => {
  let service: BooksService;
  const prisma = {
    book: {
      findMany: jest.fn(),
      count: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    $transaction: jest.fn((operations: Promise<unknown>[]) =>
      Promise.all(operations),
    ),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [BooksService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = module.get(BooksService);
  });

  describe('findAll', () => {
    it('applies defaults and returns pagination metadata', async () => {
      prisma.book.findMany.mockResolvedValue([{ id: 1 }]);
      prisma.book.count.mockResolvedValue(25);

      const result = await service.findAll({});

      expect(prisma.book.findMany).toHaveBeenCalledWith({
        where: {},
        include: { genre: true },
        orderBy: [{ title: 'asc' }, { id: 'asc' }],
        skip: 0,
        take: 10,
      });
      expect(result.meta).toEqual({
        total: 25,
        page: 1,
        limit: 10,
        totalPages: 3,
      });
    });

    it('builds a case-insensitive title or author search with a genre filter', async () => {
      prisma.book.findMany.mockResolvedValue([]);
      prisma.book.count.mockResolvedValue(0);

      await service.findAll({ genreId: 4, search: 'tolkien', page: 3, limit: 5 });

      const where = {
        genreId: 4,
        OR: [
          { title: { contains: 'tolkien', mode: 'insensitive' } },
          { author: { contains: 'tolkien', mode: 'insensitive' } },
        ],
      };
      expect(prisma.book.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where, skip: 10, take: 5 }),
      );
      expect(prisma.book.count).toHaveBeenCalledWith({ where });
    });
  });

  describe('findAll sorting', () => {
    it('orders by the requested field and direction with an id tiebreaker', async () => {
      prisma.book.findMany.mockResolvedValue([]);
      prisma.book.count.mockResolvedValue(0);

      await service.findAll({ sortBy: 'author', sortOrder: 'desc' });

      expect(prisma.book.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: [{ author: 'desc' }, { id: 'asc' }],
        }),
      );
    });

    it('keeps the default title ascending order when only sortOrder is given', async () => {
      prisma.book.findMany.mockResolvedValue([]);
      prisma.book.count.mockResolvedValue(0);

      await service.findAll({ sortOrder: 'desc' });

      expect(prisma.book.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: [{ title: 'desc' }, { id: 'asc' }],
        }),
      );
    });
  });

  describe('findOne', () => {
    it('includes the genre and reviews with only the reviewer name', async () => {
      prisma.book.findUnique.mockResolvedValue({ id: 1, reviews: [] });

      await service.findOne(1);

      expect(prisma.book.findUnique).toHaveBeenCalledWith({
        where: { id: 1 },
        include: {
          genre: true,
          reviews: {
            orderBy: { createdAt: 'desc' },
            include: { user: { select: { name: true } } },
          },
        },
      });
    });

    it('throws NotFoundException for an unknown id', async () => {
      prisma.book.findUnique.mockResolvedValue(null);
      await expect(service.findOne(99)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('create', () => {
    const dto = {
      title: 'Dune',
      author: 'Frank Herbert',
      isbn: '978-0-441-17271-9',
      totalCopies: 3,
      genreId: 1,
    };

    it('starts with every copy available', async () => {
      prisma.book.create.mockResolvedValue({ id: 1 });
      await service.create(dto);
      expect(prisma.book.create).toHaveBeenCalledWith({
        data: { ...dto, availableCopies: 3 },
        include: { genre: true },
      });
    });

    it('maps a duplicate ISBN to ConflictException', async () => {
      prisma.book.create.mockRejectedValue(prismaError('P2002'));
      await expect(service.create(dto)).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('maps an unknown genre to BadRequestException', async () => {
      prisma.book.create.mockRejectedValue(prismaError('P2003'));
      await expect(service.create(dto)).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });
  });

  describe('update', () => {
    it('shifts availableCopies by the change in totalCopies', async () => {
      prisma.book.findUnique.mockResolvedValue({
        id: 1,
        totalCopies: 4,
        availableCopies: 1,
      });
      prisma.book.update.mockResolvedValue({ id: 1 });

      await service.update(1, { totalCopies: 6 });

      expect(prisma.book.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { totalCopies: 6, availableCopies: { increment: 2 } },
        }),
      );
    });

    it('rejects a total below the number of copies on loan', async () => {
      prisma.book.findUnique.mockResolvedValue({
        id: 1,
        totalCopies: 4,
        availableCopies: 1,
      });
      await expect(service.update(1, { totalCopies: 2 })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(prisma.book.update).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('maps a missing book to NotFoundException', async () => {
      prisma.book.delete.mockRejectedValue(prismaError('P2025'));
      await expect(service.remove(7)).rejects.toBeInstanceOf(NotFoundException);
    });

    it('maps a book with reviews to ConflictException', async () => {
      prisma.book.delete.mockRejectedValue(prismaError('P2003'));
      await expect(service.remove(7)).rejects.toBeInstanceOf(ConflictException);
    });
  });
});
