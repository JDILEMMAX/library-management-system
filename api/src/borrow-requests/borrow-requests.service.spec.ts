import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { BorrowStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  BorrowRequestsService,
  MAX_ACTIVE_REQUESTS,
} from './borrow-requests.service';

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-12-10T10:00:00.000Z');

describe('BorrowRequestsService', () => {
  let service: BorrowRequestsService;

  const prisma = {
    book: {
      findUnique: jest.fn(),
      updateMany: jest.fn(),
      update: jest.fn(),
    },
    borrowRequest: {
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      updateMany: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    // Run the interactive transaction body against the same mock client
    prisma.$transaction.mockImplementation((work: (tx: unknown) => unknown) =>
      work(prisma),
    );
    prisma.borrowRequest.updateMany.mockResolvedValue({ count: 1 });
    prisma.borrowRequest.findUniqueOrThrow.mockResolvedValue({ id: 1 });
    prisma.book.updateMany.mockResolvedValue({ count: 1 });

    const module = await Test.createTestingModule({
      providers: [
        BorrowRequestsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();
    service = module.get(BorrowRequestsService);
  });

  const stored = (overrides: Record<string, unknown> = {}) => ({
    id: 1,
    userId: 2,
    bookId: 7,
    status: BorrowStatus.REQUESTED,
    dueDate: null,
    ...overrides,
  });

  describe('create', () => {
    const book = {
      id: 7,
      title: 'The Hobbit',
      author: 'J.R.R. Tolkien',
      availableCopies: 3,
    };

    beforeEach(() => {
      prisma.book.findUnique.mockResolvedValue(book);
      prisma.borrowRequest.findFirst.mockResolvedValue(null);
      prisma.borrowRequest.count.mockResolvedValue(0);
      prisma.borrowRequest.create.mockResolvedValue({ id: 1 });
    });

    it('snapshots the title and author and starts as REQUESTED', async () => {
      await service.create(2, { bookId: 7 });

      expect(prisma.borrowRequest.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: {
            userId: 2,
            bookId: 7,
            bookTitle: 'The Hobbit',
            bookAuthor: 'J.R.R. Tolkien',
          },
        }),
      );
    });

    it('rejects an unknown book with 404', async () => {
      prisma.book.findUnique.mockResolvedValue(null);
      await expect(service.create(2, { bookId: 99 })).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('rejects a book with no copies on the shelf', async () => {
      prisma.book.findUnique.mockResolvedValue({ ...book, availableCopies: 0 });
      await expect(service.create(2, { bookId: 7 })).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(prisma.borrowRequest.create).not.toHaveBeenCalled();
    });

    it('rejects a second open request for the same book', async () => {
      prisma.borrowRequest.findFirst.mockResolvedValue({ id: 5 });
      await expect(service.create(2, { bookId: 7 })).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('caps the number of open requests per patron', async () => {
      prisma.borrowRequest.count.mockResolvedValue(MAX_ACTIVE_REQUESTS);
      await expect(service.create(2, { bookId: 7 })).rejects.toBeInstanceOf(
        ConflictException,
      );
    });
  });

  describe('listing', () => {
    beforeEach(() => prisma.borrowRequest.findMany.mockResolvedValue([]));

    it('only returns the signed in patron requests', async () => {
      await service.findMine(2);
      expect(prisma.borrowRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: 2 } }),
      );
    });

    it('moves loans past their due date to OVERDUE before listing', async () => {
      await service.findAll({});
      expect(prisma.borrowRequest.updateMany).toHaveBeenCalledWith({
        where: {
          status: BorrowStatus.BORROWED,
          dueDate: { lt: expect.any(Date) },
        },
        data: { status: BorrowStatus.OVERDUE },
      });
    });

    it('filters the admin list by status', async () => {
      await service.findAll({ status: BorrowStatus.RETURNED });
      expect(prisma.borrowRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { status: BorrowStatus.RETURNED } }),
      );
    });
  });

  describe('updateStatus (librarian)', () => {
    it('approving takes one copy off the shelf', async () => {
      prisma.borrowRequest.findUnique.mockResolvedValue(stored());

      await service.updateStatus(1, { status: BorrowStatus.APPROVED }, NOW);

      expect(prisma.book.updateMany).toHaveBeenCalledWith({
        where: { id: 7, availableCopies: { gt: 0 } },
        data: { availableCopies: { decrement: 1 } },
      });
    });

    it('refuses to approve when the last copy is already gone', async () => {
      prisma.borrowRequest.findUnique.mockResolvedValue(stored());
      prisma.book.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        service.updateStatus(1, { status: BorrowStatus.APPROVED }, NOW),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('marking BORROWED sets a 14 day due date by default and leaves stock alone', async () => {
      prisma.borrowRequest.findUnique.mockResolvedValue(
        stored({ status: BorrowStatus.APPROVED }),
      );

      await service.updateStatus(1, { status: BorrowStatus.BORROWED }, NOW);

      expect(prisma.borrowRequest.updateMany).toHaveBeenCalledWith({
        where: { id: 1, status: BorrowStatus.APPROVED },
        data: {
          status: BorrowStatus.BORROWED,
          dueDate: new Date(NOW.getTime() + 14 * DAY),
        },
      });
      expect(prisma.book.updateMany).not.toHaveBeenCalled();
      expect(prisma.book.update).not.toHaveBeenCalled();
    });

    it('honours a custom loan length', async () => {
      prisma.borrowRequest.findUnique.mockResolvedValue(
        stored({ status: BorrowStatus.APPROVED }),
      );

      await service.updateStatus(
        1,
        { status: BorrowStatus.BORROWED, loanDays: 3 },
        NOW,
      );

      expect(prisma.borrowRequest.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            dueDate: new Date(NOW.getTime() + 3 * DAY),
          }),
        }),
      );
    });

    it('rejects loanDays on any other transition', async () => {
      prisma.borrowRequest.findUnique.mockResolvedValue(stored());
      await expect(
        service.updateStatus(
          1,
          { status: BorrowStatus.APPROVED, loanDays: 3 },
          NOW,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('returning on time records the return date, no fine and restores the copy', async () => {
      prisma.borrowRequest.findUnique.mockResolvedValue(
        stored({
          status: BorrowStatus.BORROWED,
          dueDate: new Date(NOW.getTime() + 2 * DAY),
        }),
      );

      await service.updateStatus(1, { status: BorrowStatus.RETURNED }, NOW);

      expect(prisma.borrowRequest.updateMany).toHaveBeenCalledWith({
        where: { id: 1, status: BorrowStatus.BORROWED },
        data: { status: BorrowStatus.RETURNED, returnDate: NOW, fineAmount: 0 },
      });
      expect(prisma.book.update).toHaveBeenCalledWith({
        where: { id: 7 },
        data: { availableCopies: { increment: 1 } },
      });
    });

    it('returning 3 days late charges 30 computed by the server', async () => {
      prisma.borrowRequest.findUnique.mockResolvedValue(
        stored({
          status: BorrowStatus.OVERDUE,
          dueDate: new Date(NOW.getTime() - 3 * DAY),
        }),
      );

      await service.updateStatus(1, { status: BorrowStatus.RETURNED }, NOW);

      expect(prisma.borrowRequest.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ fineAmount: 30, returnDate: NOW }),
        }),
      );
    });

    it('ignores any fineAmount a client tries to send', async () => {
      prisma.borrowRequest.findUnique.mockResolvedValue(
        stored({
          status: BorrowStatus.BORROWED,
          dueDate: new Date(NOW.getTime() + DAY),
        }),
      );

      await service.updateStatus(
        1,
        { status: BorrowStatus.RETURNED, fineAmount: 9999 } as never,
        NOW,
      );

      expect(prisma.borrowRequest.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ fineAmount: 0 }),
        }),
      );
    });

    it('cancelling an approved request gives the copy back', async () => {
      prisma.borrowRequest.findUnique.mockResolvedValue(
        stored({ status: BorrowStatus.APPROVED }),
      );

      await service.updateStatus(1, { status: BorrowStatus.CANCELLED }, NOW);

      expect(prisma.book.update).toHaveBeenCalledWith({
        where: { id: 7 },
        data: { availableCopies: { increment: 1 } },
      });
    });

    it('cancelling a request that never held a copy leaves stock alone', async () => {
      prisma.borrowRequest.findUnique.mockResolvedValue(stored());

      await service.updateStatus(1, { status: BorrowStatus.CANCELLED }, NOW);

      expect(prisma.book.update).not.toHaveBeenCalled();
    });

    it('rejects a move the lifecycle does not allow', async () => {
      prisma.borrowRequest.findUnique.mockResolvedValue(stored());
      await expect(
        service.updateStatus(1, { status: BorrowStatus.RETURNED }, NOW),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.borrowRequest.updateMany).not.toHaveBeenCalled();
    });

    it('treats RETURNED and CANCELLED as final', async () => {
      for (const status of [BorrowStatus.RETURNED, BorrowStatus.CANCELLED]) {
        prisma.borrowRequest.findUnique.mockResolvedValue(stored({ status }));
        await expect(
          service.updateStatus(1, { status: BorrowStatus.APPROVED }, NOW),
        ).rejects.toBeInstanceOf(ConflictException);
      }
    });

    it('only marks OVERDUE once the due date has passed', async () => {
      prisma.borrowRequest.findUnique.mockResolvedValue(
        stored({
          status: BorrowStatus.BORROWED,
          dueDate: new Date(NOW.getTime() + DAY),
        }),
      );
      await expect(
        service.updateStatus(1, { status: BorrowStatus.OVERDUE }, NOW),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('reports 404 for an unknown request', async () => {
      prisma.borrowRequest.findUnique.mockResolvedValue(null);
      await expect(
        service.updateStatus(9, { status: BorrowStatus.APPROVED }, NOW),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('does not return a copy twice when two librarians race', async () => {
      prisma.borrowRequest.findUnique.mockResolvedValue(
        stored({ status: BorrowStatus.BORROWED, dueDate: NOW }),
      );
      // The second writer finds the status already changed
      prisma.borrowRequest.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        service.updateStatus(1, { status: BorrowStatus.RETURNED }, NOW),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.book.update).not.toHaveBeenCalled();
    });
  });

  describe('cancelOwn (patron)', () => {
    it('lets a patron cancel their own request', async () => {
      prisma.borrowRequest.findUnique.mockResolvedValue(stored());
      await service.cancelOwn(1, 2, { status: BorrowStatus.CANCELLED }, NOW);
      expect(prisma.borrowRequest.updateMany).toHaveBeenCalled();
    });

    it('forbids a patron from approving or returning anything', async () => {
      await expect(
        service.cancelOwn(1, 2, { status: BorrowStatus.APPROVED }, NOW),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.borrowRequest.findUnique).not.toHaveBeenCalled();
    });

    it("hides another patron's request behind a 404", async () => {
      prisma.borrowRequest.findUnique.mockResolvedValue(stored({ userId: 3 }));
      await expect(
        service.cancelOwn(1, 2, { status: BorrowStatus.CANCELLED }, NOW),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.borrowRequest.updateMany).not.toHaveBeenCalled();
    });
  });
});
