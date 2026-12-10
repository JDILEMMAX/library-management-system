import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { Role } from '@prisma/client';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { PrismaService } from '../../src/prisma/prisma.service';
import { FakePrisma } from './fake-prisma';

// Never read from a real .env: the suites must behave the same on any machine
process.env.JWT_SECRET = 'e2e-test-only-secret';

// Ids of the accounts FakePrisma seeds
export const LIBRARIAN_ID = 1;
export const PATRON_ID = 2;
export const OTHER_PATRON_ID = 3;

export interface TestContext {
  app: INestApplication<App>;
  db: FakePrisma;
  /** A signed token for a seeded account, like the one /auth/login would issue. */
  tokenFor: (userId: number) => Promise<string>;
  librarian: () => Promise<string>;
  patron: () => Promise<string>;
  otherPatron: () => Promise<string>;
  http: () => ReturnType<typeof request>;
  close: () => Promise<void>;
}

/**
 * The real AppModule with every guard, pipe and service, wired to the in-memory
 * database. Nothing touches the network or a real database.
 */
export async function createTestApp(): Promise<TestContext> {
  const db = new FakePrisma();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PrismaService)
    .useValue(db)
    .compile();

  const app = moduleRef.createNestApplication<INestApplication<App>>();
  configureApp(app);
  await app.init();

  const jwt = app.get(JwtService, { strict: false });
  const roles: Record<number, Role> = {
    [LIBRARIAN_ID]: Role.LIBRARIAN,
    [PATRON_ID]: Role.PATRON,
    [OTHER_PATRON_ID]: Role.PATRON,
  };
  const tokenFor = (userId: number) =>
    jwt.signAsync({ sub: userId, role: roles[userId] });

  return {
    app,
    db,
    tokenFor,
    librarian: () => tokenFor(LIBRARIAN_ID),
    patron: () => tokenFor(PATRON_ID),
    otherPatron: () => tokenFor(OTHER_PATRON_ID),
    http: () => request(app.getHttpServer()),
    close: () => app.close(),
  };
}

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

/** A YYYY-MM-DD date a few days ahead, always inside the 60 day booking window. */
export function daysFromNow(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}
