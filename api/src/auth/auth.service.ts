import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { isPrismaError } from '../prisma/prisma-error.util';
import { publicUserSelect } from '../users/user.select';
import { BCRYPT_ROUNDS, DUMMY_PASSWORD_HASH } from './auth.constants';
import type { JwtPayload } from './authenticated-user';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async register(dto: RegisterDto) {
    const password = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
    try {
      // role is never read from the request: self-registration is always PATRON
      return await this.prisma.user.create({
        data: {
          email: dto.email,
          name: dto.name,
          password,
          role: Role.PATRON,
        },
        select: publicUserSelect,
      });
    } catch (error) {
      if (isPrismaError(error, 'P2002')) {
        throw new ConflictException('Email is already registered');
      }
      throw error;
    }
  }

  async login(dto: LoginDto) {
    const found = await this.prisma.user.findUnique({
      where: { email: dto.email },
      select: { ...publicUserSelect, password: true },
    });

    const passwordMatches = await bcrypt.compare(
      dto.password,
      found?.password ?? DUMMY_PASSWORD_HASH,
    );
    if (!found || !passwordMatches) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const { password: _password, ...user } = found;
    const payload: JwtPayload = { sub: user.id, role: user.role };
    return { accessToken: await this.jwtService.signAsync(payload), user };
  }
}
