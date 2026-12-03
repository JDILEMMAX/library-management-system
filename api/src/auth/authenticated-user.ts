import type { Role } from '@prisma/client';
import type { Request } from 'express';

export interface JwtPayload {
  sub: number;
  role: Role;
}

export interface AuthenticatedUser {
  userId: number;
  email: string;
  role: Role;
}

export type AuthenticatedRequest = Request & { user: AuthenticatedUser };
