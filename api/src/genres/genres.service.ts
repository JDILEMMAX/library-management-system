import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { isPrismaError } from '../prisma/prisma-error.util';
import { CreateGenreDto } from './dto/create-genre.dto';
import { UpdateGenreDto } from './dto/update-genre.dto';
import { slugify } from './slugify';

const withBookCount = { _count: { select: { books: true } } } as const;

@Injectable()
export class GenresService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateGenreDto) {
    const slug = dto.slug ?? slugify(dto.name);
    if (!slug) {
      throw new BadRequestException(
        'name must contain at least one letter or digit',
      );
    }
    try {
      return await this.prisma.genre.create({
        data: { name: dto.name, slug },
        include: withBookCount,
      });
    } catch (error) {
      if (isPrismaError(error, 'P2002')) {
        throw new ConflictException(
          'A genre with this name or slug already exists',
        );
      }
      throw error;
    }
  }

  findAll() {
    return this.prisma.genre.findMany({
      orderBy: { name: 'asc' },
      include: withBookCount,
    });
  }

  async findOne(id: number) {
    const genre = await this.prisma.genre.findUnique({
      where: { id },
      include: withBookCount,
    });
    if (!genre) {
      throw new NotFoundException(`Genre ${id} not found`);
    }
    return genre;
  }

  async update(id: number, dto: UpdateGenreDto) {
    try {
      return await this.prisma.genre.update({
        where: { id },
        data: { name: dto.name, slug: dto.slug },
        include: withBookCount,
      });
    } catch (error) {
      if (isPrismaError(error, 'P2025')) {
        throw new NotFoundException(`Genre ${id} not found`);
      }
      if (isPrismaError(error, 'P2002')) {
        throw new ConflictException(
          'A genre with this name or slug already exists',
        );
      }
      throw error;
    }
  }

  async remove(id: number) {
    try {
      return await this.prisma.genre.delete({ where: { id } });
    } catch (error) {
      if (isPrismaError(error, 'P2025')) {
        throw new NotFoundException(`Genre ${id} not found`);
      }
      if (isPrismaError(error, 'P2003')) {
        throw new ConflictException(
          'Genre still has books. Move or delete them first',
        );
      }
      throw error;
    }
  }
}
