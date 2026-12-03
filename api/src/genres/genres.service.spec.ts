import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { GenresService } from './genres.service';
import { slugify } from './slugify';

const prismaError = (code: string) =>
  new Prisma.PrismaClientKnownRequestError('boom', {
    code,
    clientVersion: 'test',
  });

describe('slugify', () => {
  it('produces lowercase hyphenated slugs', () => {
    expect(slugify('  Science Fiction! ')).toBe('science-fiction');
    expect(slugify('Café & Crème')).toBe('cafe-creme');
    expect(slugify('???')).toBe('');
  });
});

describe('GenresService', () => {
  let service: GenresService;
  const prisma = {
    genre: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [GenresService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = module.get(GenresService);
  });

  it('derives the slug from the name when none is given', async () => {
    prisma.genre.create.mockResolvedValue({ id: 1 });
    await service.create({ name: 'Historical Fiction' });
    expect(prisma.genre.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { name: 'Historical Fiction', slug: 'historical-fiction' },
      }),
    );
  });

  it('rejects a name that yields an empty slug', async () => {
    await expect(service.create({ name: '???' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('maps duplicate names to ConflictException', async () => {
    prisma.genre.create.mockRejectedValue(prismaError('P2002'));
    await expect(service.create({ name: 'Mystery' })).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('throws NotFoundException for an unknown genre', async () => {
    prisma.genre.findUnique.mockResolvedValue(null);
    await expect(service.findOne(5)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('refuses to delete a genre that still has books', async () => {
    prisma.genre.delete.mockRejectedValue(prismaError('P2003'));
    await expect(service.remove(1)).rejects.toBeInstanceOf(ConflictException);
  });

  it('maps updating a missing genre to NotFoundException', async () => {
    prisma.genre.update.mockRejectedValue(prismaError('P2025'));
    await expect(service.update(9, { name: 'X' })).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
