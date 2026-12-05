import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { Role } from '@prisma/client';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './app.module';
import { PrismaService } from './prisma/prisma.service';

process.env.JWT_SECRET ??= 'test-only-secret';

const accounts: Record<number, { id: number; email: string; role: Role }> = {
  1: { id: 1, email: 'librarian@example.com', role: Role.LIBRARIAN },
  2: { id: 2, email: 'patron@example.com', role: Role.PATRON },
};

const prisma = {
  user: {
    findUnique: jest.fn(({ where }: { where: { id?: number } }) =>
      Promise.resolve(where.id ? (accounts[where.id] ?? null) : null),
    ),
    create: jest.fn(),
  },
  book: {
    findMany: jest.fn().mockResolvedValue([]),
    count: jest.fn().mockResolvedValue(0),
    create: jest.fn().mockResolvedValue({ id: 1 }),
  },
  genre: {
    create: jest.fn().mockResolvedValue({ id: 1 }),
    findMany: jest.fn().mockResolvedValue([]),
  },
  $transaction: jest.fn((operations: Promise<unknown>[]) =>
    Promise.all(operations),
  ),
};

async function createApp(): Promise<INestApplication<App>> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PrismaService)
    .useValue(prisma)
    .compile();
  const app = moduleRef.createNestApplication<INestApplication<App>>();
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.init();
  return app;
}

describe('HTTP security boundaries', () => {
  let app: INestApplication<App>;
  let librarianToken: string;
  let patronToken: string;

  const validBook = {
    title: 'Dune',
    author: 'Frank Herbert',
    isbn: '978-0-441-17271-9',
    totalCopies: 2,
    genreId: 1,
  };

  beforeAll(async () => {
    app = await createApp();
    const secret = app.get(ConfigService).getOrThrow<string>('JWT_SECRET');
    const jwt = new JwtService({ secret });
    librarianToken = await jwt.signAsync({ sub: 1, role: Role.LIBRARIAN });
    patronToken = await jwt.signAsync({ sub: 2, role: Role.PATRON });
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    prisma.book.create.mockClear();
    prisma.user.create.mockClear();
  });

  it('serves the catalog publicly', async () => {
    await request(app.getHttpServer()).get('/books').expect(200);
    await request(app.getHttpServer()).get('/genres').expect(200);
  });

  it('rejects out-of-range pagination and non-numeric filters', async () => {
    await request(app.getHttpServer()).get('/books?limit=1000').expect(400);
    await request(app.getHttpServer()).get('/books?genreId=abc').expect(400);
    await request(app.getHttpServer()).get('/books/not-a-number').expect(400);
  });

  it('accepts only whitelisted sort fields and directions', async () => {
    await request(app.getHttpServer())
      .get('/books?sortBy=author&sortOrder=desc')
      .expect(200);
    await request(app.getHttpServer()).get('/books?sortBy=isbn').expect(400);
    await request(app.getHttpServer()).get('/books?sortOrder=up').expect(400);
  });

  it('returns 401 for a write without a token', async () => {
    await request(app.getHttpServer()).post('/books').send(validBook).expect(401);
    await request(app.getHttpServer()).delete('/books/1').expect(401);
    await request(app.getHttpServer()).post('/genres').send({ name: 'X' }).expect(401);
  });

  it('returns 401 for a tampered token', async () => {
    await request(app.getHttpServer())
      .post('/books')
      .set('Authorization', `Bearer ${librarianToken}x`)
      .send(validBook)
      .expect(401);
  });

  it('returns 403 when a patron attempts a write', async () => {
    await request(app.getHttpServer())
      .post('/books')
      .set('Authorization', `Bearer ${patronToken}`)
      .send(validBook)
      .expect(403);
    await request(app.getHttpServer())
      .patch('/genres/1')
      .set('Authorization', `Bearer ${patronToken}`)
      .send({ name: 'X' })
      .expect(403);
    expect(prisma.book.create).not.toHaveBeenCalled();
  });

  it('lets a librarian create a book and strips unknown fields', async () => {
    await request(app.getHttpServer())
      .post('/books')
      .set('Authorization', `Bearer ${librarianToken}`)
      .send({ ...validBook, availableCopies: 999, id: 50 })
      .expect(201);

    expect(prisma.book.create.mock.calls[0][0].data).toEqual({
      ...validBook,
      availableCopies: 2,
    });
  });

  it('rejects an invalid book body with 400', async () => {
    const response = await request(app.getHttpServer())
      .post('/books')
      .set('Authorization', `Bearer ${librarianToken}`)
      .send({ title: '', totalCopies: 0, genreId: 'one' })
      .expect(400);
    expect(response.body.message.length).toBeGreaterThan(1);
  });

  it('denies a valid token whose account no longer exists', async () => {
    const secret = app.get(ConfigService).getOrThrow<string>('JWT_SECRET');
    const ghost = await new JwtService({ secret }).signAsync({
      sub: 404,
      role: Role.LIBRARIAN,
    });
    await request(app.getHttpServer())
      .post('/books')
      .set('Authorization', `Bearer ${ghost}`)
      .send(validBook)
      .expect(401);
  });

  it('ignores a role supplied at registration', async () => {
    prisma.user.create.mockResolvedValue({ id: 3, email: 'a@example.com' });
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email: 'A@Example.com ',
        name: 'Eve',
        password: 'Secret#1234',
        role: 'LIBRARIAN',
      })
      .expect(201);

    const { data } = prisma.user.create.mock.calls[0][0];
    expect(data.role).toBe(Role.PATRON);
    expect(data.email).toBe('a@example.com');
  });

  it('rejects weak registration input', async () => {
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({ email: 'nope', name: '', password: 'short' })
      .expect(400);
  });

  it('protects and sanitizes the profile endpoint', async () => {
    await request(app.getHttpServer()).get('/users/profile').expect(401);

    prisma.user.findUnique.mockImplementationOnce(() =>
      Promise.resolve(accounts[2]),
    );
    prisma.user.findUnique.mockImplementationOnce(() =>
      Promise.resolve({ ...accounts[2], name: 'Paul' }),
    );
    const response = await request(app.getHttpServer())
      .get('/users/profile')
      .set('Authorization', `Bearer ${patronToken}`)
      .expect(200);
    expect(response.body).not.toHaveProperty('password');
    expect(response.body.email).toBe('patron@example.com');
  });
});

describe('Login rate limiting', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await createApp();
    prisma.user.findUnique.mockImplementation(() => Promise.resolve(null));
  });

  afterAll(async () => {
    await app.close();
  });

  it('answers 429 after five attempts in a minute', async () => {
    const attempt = () =>
      request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: 'x@example.com', password: 'whatever1' });

    for (let i = 0; i < 5; i++) {
      await attempt().expect(401);
    }
    await attempt().expect(429);
  });
});
