import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { isPrismaError } from '../prisma/prisma-error.util';
import { PrismaService } from '../prisma/prisma.service';
import { CreateReviewDto } from './dto/create-review.dto';

// Only the reviewer name is exposed, never the email or password hash
const reviewInclude = {
  user: { select: { name: true } },
} satisfies Prisma.ReviewInclude;

@Injectable()
export class ReviewsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(bookId: number, userId: number, dto: CreateReviewDto) {
    const book = await this.prisma.book.findUnique({
      where: { id: bookId },
      select: { id: true },
    });
    if (!book) {
      throw new NotFoundException(`Book ${bookId} not found`);
    }

    try {
      return await this.prisma.review.create({
        data: {
          bookId,
          userId,
          rating: dto.rating,
          // An empty comment is stored as null so the UI has one "no text" case
          comment: dto.comment ? dto.comment : null,
        },
        include: reviewInclude,
      });
    } catch (error) {
      // The unique (bookId, userId) index is the real guard: two simultaneous
      // posts cannot both pass, so the loser lands here
      if (isPrismaError(error, 'P2002')) {
        throw new ConflictException('You have already reviewed this book');
      }
      // The book was deleted between the lookup and the insert
      if (isPrismaError(error, 'P2003')) {
        throw new NotFoundException(`Book ${bookId} not found`);
      }
      throw error;
    }
  }

  /** The author may delete their own review and a librarian may moderate any. */
  async remove(id: number, actor: AuthenticatedUser) {
    const review = await this.prisma.review.findUnique({
      where: { id },
      select: { id: true, userId: true },
    });
    if (!review) {
      throw new NotFoundException(`Review ${id} not found`);
    }
    // Review ids are public on the book page, so a refusal can be honest
    if (review.userId !== actor.userId && actor.role !== Role.LIBRARIAN) {
      throw new ForbiddenException('You can only delete your own review');
    }

    try {
      return await this.prisma.review.delete({
        where: { id },
        include: reviewInclude,
      });
    } catch (error) {
      if (isPrismaError(error, 'P2025')) {
        throw new NotFoundException(`Review ${id} not found`);
      }
      throw error;
    }
  }
}
