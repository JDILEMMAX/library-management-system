import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { isPrismaError } from '../prisma/prisma-error.util';
import { CreateBookDto } from './dto/create-book.dto';
import {
  DEFAULT_LIMIT,
  DEFAULT_PAGE,
  QueryBooksDto,
} from './dto/query-books.dto';
import { UpdateBookDto } from './dto/update-book.dto';

@Injectable()
export class BooksService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: QueryBooksDto) {
    const { genreId, search, sortBy = 'title', sortOrder = 'asc' } = query;
    const page = query.page ?? DEFAULT_PAGE;
    const limit = query.limit ?? DEFAULT_LIMIT;

    const where: Prisma.BookWhereInput = {
      ...(genreId !== undefined && { genreId }),
      ...(search && {
        OR: [
          { title: { contains: search, mode: 'insensitive' } },
          { author: { contains: search, mode: 'insensitive' } },
        ],
      }),
    };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.book.findMany({
        where,
        include: { genre: true },
        // id is the final tiebreaker so pages never overlap or skip rows
        orderBy: [{ [sortBy]: sortOrder }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.book.count({ where }),
    ]);

    return {
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findOne(id: number) {
    const book = await this.prisma.book.findUnique({
      where: { id },
      include: {
        genre: true,
        // Only the reviewer name is exposed, never the email or password hash
        reviews: {
          orderBy: { createdAt: 'desc' },
          include: { user: { select: { name: true } } },
        },
      },
    });
    if (!book) {
      throw new NotFoundException(`Book ${id} not found`);
    }
    return book;
  }

  async create(dto: CreateBookDto) {
    try {
      return await this.prisma.book.create({
        data: { ...dto, availableCopies: dto.totalCopies },
        include: { genre: true },
      });
    } catch (error) {
      throw this.translateWriteError(error, dto.genreId);
    }
  }

  async update(id: number, dto: UpdateBookDto) {
    const existing = await this.findOne(id);
    const data: Prisma.BookUncheckedUpdateInput = { ...dto };

    if (dto.totalCopies !== undefined) {
      const onLoan = existing.totalCopies - existing.availableCopies;
      if (dto.totalCopies < onLoan) {
        throw new BadRequestException(
          `totalCopies cannot be below the ${onLoan} copies currently on loan`,
        );
      }
      data.availableCopies = {
        increment: dto.totalCopies - existing.totalCopies,
      };
    }

    try {
      return await this.prisma.book.update({
        where: { id },
        data,
        include: { genre: true },
      });
    } catch (error) {
      if (isPrismaError(error, 'P2025')) {
        throw new NotFoundException(`Book ${id} not found`);
      }
      throw this.translateWriteError(error, dto.genreId);
    }
  }

  async remove(id: number) {
    try {
      return await this.prisma.book.delete({
        where: { id },
        include: { genre: true },
      });
    } catch (error) {
      if (isPrismaError(error, 'P2025')) {
        throw new NotFoundException(`Book ${id} not found`);
      }
      if (isPrismaError(error, 'P2003')) {
        throw new ConflictException(
          'Book has reviews or borrow records and cannot be deleted',
        );
      }
      throw error;
    }
  }

  private translateWriteError(error: unknown, genreId?: number): unknown {
    if (isPrismaError(error, 'P2002')) {
      return new ConflictException('A book with this ISBN already exists');
    }
    if (isPrismaError(error, 'P2003')) {
      return new BadRequestException(`Genre ${genreId} does not exist`);
    }
    return error;
  }
}
