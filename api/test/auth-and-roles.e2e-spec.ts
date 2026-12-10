import { Role } from '@prisma/client';
import { TestContext, bearer, createTestApp } from './support/test-app';

// Who may call what: the full chain of throttler, JWT guard, roles guard,
// validation pipe and service for authentication and the librarian only routes
describe('Authentication and role boundaries (e2e)', () => {
  let ctx: TestContext;

  const validBook = {
    title: 'Neuromancer',
    author: 'William Gibson',
    isbn: '978-0-441-56956-4',
    totalCopies: 3,
    genreId: 1,
  };

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx.close();
  });

  beforeEach(() => {
    ctx.db.reset();
  });

  describe('registration and login', () => {
    it('registers a patron, logs in and reads the profile with the issued token', async () => {
      const registered = await ctx
        .http()
        .post('/auth/register')
        .send({
          email: 'New@Example.com ',
          name: ' Nia ',
          password: 'Secret#1234',
        })
        .expect(201);
      expect(registered.body).toMatchObject({
        email: 'new@example.com',
        name: 'Nia',
        role: Role.PATRON,
      });
      expect(registered.body).not.toHaveProperty('password');

      const login = await ctx
        .http()
        .post('/auth/login')
        .send({ email: 'new@example.com', password: 'Secret#1234' })
        .expect(200);
      expect(login.body.accessToken).toEqual(expect.any(String));
      expect(login.body.user).not.toHaveProperty('password');

      const profile = await ctx
        .http()
        .get('/users/profile')
        .set(bearer(login.body.accessToken))
        .expect(200);
      expect(profile.body.email).toBe('new@example.com');
      expect(profile.body).not.toHaveProperty('password');
    });

    it('ignores a role sent at registration, so nobody can self-promote', async () => {
      const response = await ctx
        .http()
        .post('/auth/register')
        .send({
          email: 'sneaky@example.com',
          name: 'Sneaky',
          password: 'Secret#1234',
          role: 'LIBRARIAN',
        })
        .expect(201);
      expect(response.body.role).toBe(Role.PATRON);
    });

    it('answers 409 for a second registration with the same email', async () => {
      await ctx
        .http()
        .post('/auth/register')
        .send({
          email: 'patron@example.com',
          name: 'Dup',
          password: 'Secret#1234',
        })
        .expect(409);
    });

    it('rejects weak or malformed registration input with 400', async () => {
      const response = await ctx
        .http()
        .post('/auth/register')
        .send({ email: 'not-an-email', name: '', password: 'short' })
        .expect(400);
      expect(response.body.message.length).toBeGreaterThanOrEqual(3);
    });

    it('answers the same 401 for a wrong password and an unknown email', async () => {
      const wrongPassword = await ctx
        .http()
        .post('/auth/login')
        .send({ email: 'patron@example.com', password: 'Wrong#Password1' })
        .expect(401);
      const unknownEmail = await ctx
        .http()
        .post('/auth/login')
        .send({ email: 'ghost@example.com', password: 'Wrong#Password1' })
        .expect(401);
      expect(wrongPassword.body).toEqual(unknownEmail.body);
    });
  });

  describe('token handling', () => {
    it('answers 401 without a token and for a tampered one', async () => {
      await ctx.http().get('/users/profile').expect(401);
      const token = await ctx.patron();
      await ctx
        .http()
        .get('/users/profile')
        .set(bearer(`${token}x`))
        .expect(401);
    });

    it('locks out a valid token whose account was deleted', async () => {
      const token = await ctx.patron();
      ctx.db.user.rows = ctx.db.user.rows.filter((user) => user.id !== 2);
      await ctx.http().get('/users/profile').set(bearer(token)).expect(401);
    });

    it('reads the role from the database, so a demoted librarian loses access at once', async () => {
      const token = await ctx.librarian();
      await ctx
        .http()
        .post('/books')
        .set(bearer(token))
        .send(validBook)
        .expect(201);

      ctx.db.user.rows.find((user) => user.id === 1)!.role = Role.PATRON;
      await ctx
        .http()
        .post('/books')
        .set(bearer(token))
        .send({ ...validBook, isbn: '978-0-14-312854-0' })
        .expect(403);
    });
  });

  describe('librarian only write routes', () => {
    it('answers 401 for every write route without a token', async () => {
      await ctx.http().post('/books').send(validBook).expect(401);
      await ctx.http().patch('/books/1').send({ title: 'X' }).expect(401);
      await ctx.http().delete('/books/1').expect(401);
      await ctx.http().post('/genres').send({ name: 'Poetry' }).expect(401);
      await ctx.http().patch('/genres/1').send({ name: 'X' }).expect(401);
      await ctx.http().delete('/genres/1').expect(401);
    });

    it('answers 403 when a patron attempts any write and changes nothing', async () => {
      const token = await ctx.patron();
      const booksBefore = ctx.db.book.rows.length;
      await ctx
        .http()
        .post('/books')
        .set(bearer(token))
        .send(validBook)
        .expect(403);
      await ctx
        .http()
        .patch('/books/1')
        .set(bearer(token))
        .send({ title: 'X' })
        .expect(403);
      await ctx.http().delete('/books/1').set(bearer(token)).expect(403);
      await ctx
        .http()
        .post('/genres')
        .set(bearer(token))
        .send({ name: 'Poetry' })
        .expect(403);
      await ctx.http().delete('/genres/1').set(bearer(token)).expect(403);

      expect(ctx.db.book.rows).toHaveLength(booksBefore);
      expect(ctx.db.book.rows[0].title).toBe('Dune');
    });

    it('answers 403 when a patron opens any admin route', async () => {
      const token = await ctx.patron();
      await ctx
        .http()
        .get('/admin/borrow-requests')
        .set(bearer(token))
        .expect(403);
      await ctx
        .http()
        .patch('/admin/borrow-requests/1')
        .set(bearer(token))
        .send({ status: 'APPROVED' })
        .expect(403);
      await ctx.http().get('/admin/bookings').set(bearer(token)).expect(403);
      await ctx
        .http()
        .patch('/admin/bookings/1/cancel')
        .set(bearer(token))
        .expect(403);
    });

    it('lets a librarian create a book, derives the stock and strips forged fields', async () => {
      const response = await ctx
        .http()
        .post('/books')
        .set(bearer(await ctx.librarian()))
        .send({ ...validBook, availableCopies: 999, id: 50 })
        .expect(201);

      expect(response.body).toMatchObject({
        title: 'Neuromancer',
        totalCopies: 3,
        availableCopies: 3,
      });
      expect(response.body.id).not.toBe(50);
    });

    it('rejects invalid book bodies with 400 and duplicate ISBNs with 409', async () => {
      const token = await ctx.librarian();
      await ctx
        .http()
        .post('/books')
        .set(bearer(token))
        .send({ title: '', isbn: 'abc', totalCopies: 0, genreId: 'one' })
        .expect(400);
      await ctx
        .http()
        .post('/books')
        .set(bearer(token))
        .send({ ...validBook, isbn: '978-0-441-17271-9' })
        .expect(409);
      await ctx
        .http()
        .post('/books')
        .set(bearer(token))
        .send({ ...validBook, genreId: 99 })
        .expect(400);
    });
  });

  describe('public catalog routes', () => {
    it('serves the catalog without a token and validates the query string', async () => {
      const list = await ctx.http().get('/books').expect(200);
      expect(list.body.data).toHaveLength(2);
      expect(list.body.meta).toMatchObject({ total: 2, page: 1 });

      await ctx.http().get('/genres').expect(200);
      await ctx.http().get('/books?limit=1000').expect(400);
      await ctx.http().get('/books?sortBy=isbn').expect(400);
      await ctx.http().get('/books/not-a-number').expect(400);
      await ctx.http().get('/books/999').expect(404);
    });
  });

  // Last on purpose: it spends the five login attempts allowed per minute
  describe('rate limiting', () => {
    it('answers 429 once login is attempted more than five times a minute', async () => {
      const attempt = () =>
        ctx
          .http()
          .post('/auth/login')
          .send({ email: 'ghost@example.com', password: 'Wrong#Password1' });

      // The earlier login tests already used some of the allowance
      let status = 0;
      for (let tries = 0; tries < 6 && status !== 429; tries++) {
        status = (await attempt()).status;
      }
      expect(status).toBe(429);
    });
  });
});
