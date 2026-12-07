import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BorrowStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateBorrowRequestDto } from './dto/create-borrow-request.dto';
import { QueryBorrowRequestsDto } from './dto/query-borrow-requests.dto';
import {
  DEFAULT_LOAN_DAYS,
  UpdateBorrowStatusDto,
} from './dto/update-borrow-status.dto';
import { calculateFine } from './fine-calculator';

const { REQUESTED, APPROVED, BORROWED, RETURNED, OVERDUE, CANCELLED } =
  BorrowStatus;

// Every legal move of the lifecycle. Anything not listed here is rejected
export const TRANSITIONS: Record<BorrowStatus, BorrowStatus[]> = {
  [REQUESTED]: [APPROVED, CANCELLED],
  [APPROVED]: [BORROWED, CANCELLED],
  [BORROWED]: [RETURNED, OVERDUE],
  [OVERDUE]: [RETURNED],
  [RETURNED]: [],
  [CANCELLED]: [],
};

// A request that is still open, so a patron cannot queue the same book twice
const ACTIVE_STATUSES: BorrowStatus[] = [REQUESTED, APPROVED, BORROWED, OVERDUE];

export const MAX_ACTIVE_REQUESTS = 5;
const MAX_LIST = 200;

// Interactive transactions on a remote database need more room than the 5 second default
const TRANSACTION_OPTIONS = { maxWait: 10_000, timeout: 20_000 };

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const bookSummary = {
  select: { coverImage: true, genreId: true, availableCopies: true },
} satisfies Prisma.BorrowRequestInclude['book'];

const patronInclude = { book: bookSummary } satisfies Prisma.BorrowRequestInclude;

const adminInclude = {
  book: bookSummary,
  user: { select: { id: true, name: true, email: true } },
} satisfies Prisma.BorrowRequestInclude;

@Injectable()
export class BorrowRequestsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: number, dto: CreateBorrowRequestDto) {
    const book = await this.prisma.book.findUnique({
      where: { id: dto.bookId },
    });
    if (!book) {
      throw new NotFoundException(`Book ${dto.bookId} not found`);
    }
    if (book.availableCopies < 1) {
      throw new ConflictException('No copies of this book are available right now');
    }

    const duplicate = await this.prisma.borrowRequest.findFirst({
      where: { userId, bookId: book.id, status: { in: ACTIVE_STATUSES } },
    });
    if (duplicate) {
      throw new ConflictException('You already have an open request for this book');
    }

    const open = await this.prisma.borrowRequest.count({
      where: { userId, status: { in: ACTIVE_STATUSES } },
    });
    if (open >= MAX_ACTIVE_REQUESTS) {
      throw new ConflictException(
        `You can have at most ${MAX_ACTIVE_REQUESTS} open requests at a time`,
      );
    }

    // Title and author are copied so the record keeps reading correctly
    // even if the catalog entry is edited later
    return this.prisma.borrowRequest.create({
      data: {
        userId,
        bookId: book.id,
        bookTitle: book.title,
        bookAuthor: book.author,
      },
      include: patronInclude,
    });
  }

  async findMine(userId: number) {
    await this.markOverdue();
    return this.prisma.borrowRequest.findMany({
      where: { userId },
      include: patronInclude,
      orderBy: [{ requestDate: 'desc' }, { id: 'desc' }],
      take: MAX_LIST,
    });
  }

  async findAll(query: QueryBorrowRequestsDto) {
    await this.markOverdue();
    return this.prisma.borrowRequest.findMany({
      where: query.status ? { status: query.status } : {},
      include: adminInclude,
      orderBy: [{ requestDate: 'desc' }, { id: 'desc' }],
      take: MAX_LIST,
    });
  }

  /** Librarian transition. Any request may move along the lifecycle. */
  updateStatus(id: number, dto: UpdateBorrowStatusDto, now = new Date()) {
    return this.transition(id, dto, now);
  }

  /** Patron transition. Patrons may only cancel their own request. */
  async cancelOwn(
    id: number,
    userId: number,
    dto: UpdateBorrowStatusDto,
    now = new Date(),
  ) {
    if (dto.status !== CANCELLED) {
      throw new ForbiddenException('Patrons can only cancel their own requests');
    }
    return this.transition(id, dto, now, userId);
  }

  /** Books past their due date become OVERDUE so every list tells the truth. */
  private async markOverdue(now = new Date()) {
    await this.prisma.borrowRequest.updateMany({
      where: { status: BORROWED, dueDate: { lt: now } },
      data: { status: OVERDUE },
    });
  }

  private transition(
    id: number,
    dto: UpdateBorrowStatusDto,
    now: Date,
    ownerId?: number,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const request = await tx.borrowRequest.findUnique({ where: { id } });
      // A patron probing someone else's id learns nothing: it looks missing
      if (!request || (ownerId !== undefined && request.userId !== ownerId)) {
        throw new NotFoundException(`Borrow request ${id} not found`);
      }

      const next = dto.status;
      if (!TRANSITIONS[request.status].includes(next)) {
        throw new ConflictException(
          `A request that is ${request.status} cannot become ${next}`,
        );
      }
      if (dto.loanDays !== undefined && next !== BORROWED) {
        throw new BadRequestException(
          'loanDays only applies when marking a request BORROWED',
        );
      }

      const data: Prisma.BorrowRequestUpdateManyMutationInput = { status: next };

      if (next === BORROWED) {
        data.dueDate = new Date(
          now.getTime() + (dto.loanDays ?? DEFAULT_LOAN_DAYS) * MS_PER_DAY,
        );
      }
      if (next === OVERDUE && !(request.dueDate && request.dueDate < now)) {
        throw new BadRequestException('This book is not past its due date yet');
      }
      if (next === RETURNED) {
        // The server clock and the stored due date decide the fine. The client never sends one
        data.returnDate = now;
        data.fineAmount = request.dueDate
          ? calculateFine(request.dueDate, now)
          : 0;
      }

      // The status in the where clause makes two simultaneous changes safe:
      // only the first one matches, the second finds nothing to update
      const moved = await tx.borrowRequest.updateMany({
        where: { id, status: request.status },
        data,
      });
      if (moved.count === 0) {
        throw new ConflictException('This request was changed by someone else. Reload and retry');
      }

      // A copy is held from approval until the book comes back or the approval is withdrawn
      if (next === APPROVED) {
        const taken = await tx.book.updateMany({
          where: { id: request.bookId, availableCopies: { gt: 0 } },
          data: { availableCopies: { decrement: 1 } },
        });
        if (taken.count === 0) {
          throw new ConflictException('No copies of this book are available to approve');
        }
      }
      if (next === RETURNED || (next === CANCELLED && request.status === APPROVED)) {
        await tx.book.update({
          where: { id: request.bookId },
          data: { availableCopies: { increment: 1 } },
        });
      }

      return tx.borrowRequest.findUniqueOrThrow({
        where: { id },
        include: adminInclude,
      });
    }, TRANSACTION_OPTIONS);
  }
}
