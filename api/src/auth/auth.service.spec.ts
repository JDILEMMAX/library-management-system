import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { Prisma, Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;
  let jwt: JwtService;
  const prisma = { user: { create: jest.fn(), findUnique: jest.fn() } };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: JwtService, useValue: new JwtService({ secret: 'test' }) },
      ],
    }).compile();
    service = module.get(AuthService);
    jwt = module.get(JwtService);
  });

  describe('register', () => {
    const dto = { email: 'new@example.com', name: 'New', password: 'Secret#1234' };

    it('stores a bcrypt hash and forces the PATRON role', async () => {
      prisma.user.create.mockResolvedValue({ id: 1, email: dto.email });

      await service.register(dto);

      const { data, select } = prisma.user.create.mock.calls[0][0];
      expect(data.role).toBe(Role.PATRON);
      expect(data.password).not.toBe(dto.password);
      await expect(bcrypt.compare(dto.password, data.password)).resolves.toBe(
        true,
      );
      expect(select).not.toHaveProperty('password');
    });

    it('maps a duplicate email to ConflictException', async () => {
      prisma.user.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('dup', {
          code: 'P2002',
          clientVersion: 'test',
        }),
      );
      await expect(service.register(dto)).rejects.toBeInstanceOf(
        ConflictException,
      );
    });
  });

  describe('login', () => {
    const password = 'Secret#1234';
    let stored: Record<string, unknown>;

    beforeAll(async () => {
      stored = {
        id: 7,
        email: 'lib@example.com',
        name: 'Lib',
        role: Role.LIBRARIAN,
        password: await bcrypt.hash(password, 4),
      };
    });

    it('returns a signed token and a user without the password hash', async () => {
      prisma.user.findUnique.mockResolvedValue(stored);

      const result = await service.login({ email: 'lib@example.com', password });

      expect(result.user).not.toHaveProperty('password');
      expect(result.user.id).toBe(7);
      const payload = await jwt.verifyAsync(result.accessToken);
      expect(payload).toMatchObject({ sub: 7, role: Role.LIBRARIAN });
    });

    it('rejects a wrong password', async () => {
      prisma.user.findUnique.mockResolvedValue(stored);
      await expect(
        service.login({ email: 'lib@example.com', password: 'wrong-password' }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('rejects an unknown email with the same error', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      await expect(
        service.login({ email: 'nobody@example.com', password }),
      ).rejects.toThrow('Invalid email or password');
    });
  });
});
