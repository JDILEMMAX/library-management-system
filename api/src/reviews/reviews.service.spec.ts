import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Prisma, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ReviewsService } from './reviews.service';

const prismaError = (code: string) =>
  new Prisma.PrismaClientKnownRequestError('boom', {
    code,
    clientVersion: 'test',
  });

const patron = { userId: 2, email: 'patron@example.com', role: Role.PATRON };
const librarian = {
  userId: 1,
  email: 'librarian@example.com',
  role: Role.LIBRARIAN,
};

describe('ReviewsService', () => {
  let service: ReviewsService;
  const prisma = {
    book: { findUnique: jest.fn() },
    review: {
      create: jest.fn(),
      findUnique: jest.fn(),
      delete: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [ReviewsService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = module.get(ReviewsService);
  });

  describe('create', () => {
    it('stores the review for the route book and the token user', async () => {
      prisma.book.findUnique.mockResolvedValue({ id: 7 });
      prisma.review.create.mockResolvedValue({ id: 1, rating: 5 });

      const result = await service.create(7, 2, {
        rating: 5,
        comment: 'Superb',
      });

      expect(result).toEqual({ id: 1, rating: 5 });
      expect(prisma.review.create).toHaveBeenCalledWith({
        data: { bookId: 7, userId: 2, rating: 5, comment: 'Superb' },
        include: { user: { select: { name: true } } },
      });
    });

    it('stores a missing or empty comment as null', async () => {
      prisma.book.findUnique.mockResolvedValue({ id: 7 });
      prisma.review.create.mockResolvedValue({ id: 1 });

      await service.create(7, 2, { rating: 4 });
      await service.create(7, 2, { rating: 4, comment: '' });

      for (const [args] of prisma.review.create.mock.calls as [
        { data: { comment: unknown } },
      ][]) {
        expect(args.data.comment).toBeNull();
      }
    });

    it('answers 404 for an unknown book without writing', async () => {
      prisma.book.findUnique.mockResolvedValue(null);

      await expect(service.create(99, 2, { rating: 5 })).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(prisma.review.create).not.toHaveBeenCalled();
    });

    it('answers 409 when the reader already reviewed the book', async () => {
      prisma.book.findUnique.mockResolvedValue({ id: 7 });
      prisma.review.create.mockRejectedValue(prismaError('P2002'));

      await expect(service.create(7, 2, { rating: 5 })).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('answers 404 when the book vanishes before the insert', async () => {
      prisma.book.findUnique.mockResolvedValue({ id: 7 });
      prisma.review.create.mockRejectedValue(prismaError('P2003'));

      await expect(service.create(7, 2, { rating: 5 })).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('rethrows errors it does not recognise', async () => {
      prisma.book.findUnique.mockResolvedValue({ id: 7 });
      prisma.review.create.mockRejectedValue(new Error('connection lost'));

      await expect(service.create(7, 2, { rating: 5 })).rejects.toThrow(
        'connection lost',
      );
    });
  });

  describe('remove', () => {
    it('lets the author delete their own review', async () => {
      prisma.review.findUnique.mockResolvedValue({ id: 3, userId: 2 });
      prisma.review.delete.mockResolvedValue({ id: 3 });

      await expect(service.remove(3, patron)).resolves.toEqual({ id: 3 });
      expect(prisma.review.delete).toHaveBeenCalledWith({
        where: { id: 3 },
        include: { user: { select: { name: true } } },
      });
    });

    it('lets a librarian delete any review', async () => {
      prisma.review.findUnique.mockResolvedValue({ id: 3, userId: 2 });
      prisma.review.delete.mockResolvedValue({ id: 3 });

      await expect(service.remove(3, librarian)).resolves.toEqual({ id: 3 });
    });

    it('refuses a patron deleting someone else review with 403', async () => {
      prisma.review.findUnique.mockResolvedValue({ id: 3, userId: 5 });

      await expect(service.remove(3, patron)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(prisma.review.delete).not.toHaveBeenCalled();
    });

    it('answers 404 for an unknown review', async () => {
      prisma.review.findUnique.mockResolvedValue(null);

      await expect(service.remove(3, librarian)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('answers 404 when a concurrent delete wins the race', async () => {
      prisma.review.findUnique.mockResolvedValue({ id: 3, userId: 2 });
      prisma.review.delete.mockRejectedValue(prismaError('P2025'));

      await expect(service.remove(3, patron)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });
});
