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
    findUnique: jest.fn(),
    updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    update: jest.fn(),
  },
  genre: {
    create: jest.fn().mockResolvedValue({ id: 1 }),
    findMany: jest.fn().mockResolvedValue([]),
  },
  space: {
    findMany: jest.fn().mockResolvedValue([{ id: 1, name: 'Room A' }]),
    findUnique: jest.fn().mockResolvedValue({ id: 1, name: 'Room A' }),
  },
  borrowRequest: {
    findMany: jest.fn().mockResolvedValue([]),
    findUnique: jest.fn(),
    findUniqueOrThrow: jest.fn().mockResolvedValue({ id: 1 }),
    findFirst: jest.fn().mockResolvedValue(null),
    count: jest.fn().mockResolvedValue(0),
    create: jest.fn().mockResolvedValue({ id: 1 }),
    updateMany: jest.fn().mockResolvedValue({ count: 1 }),
  },
  booking: {
    findMany: jest.fn().mockResolvedValue([]),
    findFirst: jest.fn().mockResolvedValue(null),
    findUnique: jest.fn(),
    create: jest.fn(),
    updateMany: jest.fn(),
  },
  $executeRaw: jest.fn().mockResolvedValue(1),
  // Handles both the array form and the interactive callback form
  $transaction: jest.fn((work: unknown) =>
    typeof work === 'function'
      ? (work as (tx: unknown) => Promise<unknown>)(prisma)
      : Promise.all(work as Promise<unknown>[]),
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

describe('Week 5 HTTP boundaries', () => {
  let app: INestApplication<App>;
  let librarianToken: string;
  let patronToken: string;

  // A date comfortably inside the 60 day window and never in the past
  const soon = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  const slot = { spaceId: 1, date: soon, startTime: '14:00', endTime: '15:30' };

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
    prisma.borrowRequest.updateMany.mockClear();
    prisma.booking.create.mockReset();
    prisma.booking.findFirst.mockReset().mockResolvedValue(null);
  });

  const asPatron = (req: request.Test) =>
    req.set('Authorization', `Bearer ${patronToken}`);
  const asLibrarian = (req: request.Test) =>
    req.set('Authorization', `Bearer ${librarianToken}`);

  it('serves the study spaces publicly', async () => {
    const response = await request(app.getHttpServer()).get('/spaces').expect(200);
    expect(response.body[0].name).toBe('Room A');
  });

  it('returns 401 on every borrow and booking route without a token', async () => {
    const server = app.getHttpServer();
    await request(server).get('/borrow-requests').expect(401);
    await request(server).post('/borrow-requests').send({ bookId: 1 }).expect(401);
    await request(server).patch('/borrow-requests/1').send({ status: 'CANCELLED' }).expect(401);
    await request(server).get('/bookings').expect(401);
    await request(server).post('/bookings').send(slot).expect(401);
    await request(server).patch('/bookings/1/cancel').expect(401);
    await request(server).get('/admin/borrow-requests').expect(401);
    await request(server).patch('/admin/borrow-requests/1').send({ status: 'APPROVED' }).expect(401);
    await request(server).get('/admin/bookings').expect(401);
  });

  it('returns 403 when a patron opens an admin route', async () => {
    const server = app.getHttpServer();
    await asPatron(request(server).get('/admin/borrow-requests')).expect(403);
    await asPatron(
      request(server).patch('/admin/borrow-requests/1').send({ status: 'APPROVED' }),
    ).expect(403);
    await asPatron(request(server).get('/admin/bookings')).expect(403);
    await asPatron(request(server).patch('/admin/bookings/1/cancel')).expect(403);
    expect(prisma.borrowRequest.updateMany).not.toHaveBeenCalled();
  });

  it('lets a librarian read the admin lists', async () => {
    const server = app.getHttpServer();
    await asLibrarian(request(server).get('/admin/borrow-requests')).expect(200);
    await asLibrarian(request(server).get('/admin/bookings')).expect(200);
  });

  it('rejects malformed borrow and booking bodies with 400', async () => {
    const server = app.getHttpServer();
    await asPatron(request(server).post('/borrow-requests').send({ bookId: 'x' })).expect(400);
    await asLibrarian(
      request(server).patch('/admin/borrow-requests/1').send({ status: 'LOST' }),
    ).expect(400);
    await asPatron(
      request(server).post('/bookings').send({ ...slot, startTime: '2pm' }),
    ).expect(400);
    await asPatron(
      request(server).post('/bookings').send({ ...slot, endTime: '14:00' }),
    ).expect(400);
  });

  it('never lets a client set the fine, the due date or the owner', async () => {
    prisma.borrowRequest.findUnique.mockResolvedValue({
      id: 1,
      userId: 2,
      bookId: 7,
      status: 'REQUESTED',
      dueDate: null,
    });
    await asLibrarian(
      request(app.getHttpServer())
        .patch('/admin/borrow-requests/1')
        .send({ status: 'CANCELLED', fineAmount: 9999, dueDate: '2020-01-01', userId: 9 }),
    ).expect(200);

    const { data } = prisma.borrowRequest.updateMany.mock.calls[0][0];
    expect(data).toEqual({ status: 'CANCELLED' });
  });

  it('answers 409 when a booking overlaps a confirmed one', async () => {
    prisma.booking.findFirst.mockResolvedValue({ startTime: '14:30', endTime: '16:00' });
    const response = await asPatron(
      request(app.getHttpServer()).post('/bookings').send(slot),
    ).expect(409);
    expect(response.body.message).toMatch(/already booked from 14:30 to 16:00/);
    expect(prisma.booking.create).not.toHaveBeenCalled();
  });

  it('creates the booking for the signed in user when the slot is free', async () => {
    prisma.booking.create.mockImplementation(({ data }: { data: { date: Date } }) =>
      Promise.resolve({ id: 7, ...data }),
    );
    const response = await asPatron(
      request(app.getHttpServer()).post('/bookings').send({ ...slot, userId: 99 }),
    ).expect(201);

    expect(prisma.booking.create.mock.calls[0][0].data.userId).toBe(2);
    expect(response.body.date).toBe(soon);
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
