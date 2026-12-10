import { BorrowStatus } from '@prisma/client';
import {
  PATRON_ID,
  TestContext,
  bearer,
  createTestApp,
} from './support/test-app';

const HOUR = 60 * 60 * 1000;

// The borrow lifecycle, stock accounting and the server side fine, through the
// whole request chain
describe('Borrow requests and fines (e2e)', () => {
  let ctx: TestContext;

  const dune = () => ctx.db.book.rows.find((book) => book.id === 1)!;
  const stored = (id = 1) =>
    ctx.db.borrowRequest.rows.find((row) => row.id === id)!;

  const request = async (bookId = 1, token?: string) =>
    ctx
      .http()
      .post('/borrow-requests')
      .set(bearer(token ?? (await ctx.patron())))
      .send({ bookId });

  const move = async (id: number, status: string, extra: object = {}) =>
    ctx
      .http()
      .patch(`/admin/borrow-requests/${id}`)
      .set(bearer(await ctx.librarian()))
      .send({ status, ...extra });

  // Walks request 1 up to BORROWED and returns it
  const lendOut = async () => {
    await request().then((res) => expect(res.status).toBe(201));
    await move(1, 'APPROVED').then((res) => expect(res.status).toBe(200));
    await move(1, 'BORROWED').then((res) => expect(res.status).toBe(200));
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

  describe('requesting a book', () => {
    it('answers 401 without a token', async () => {
      await ctx.http().post('/borrow-requests').send({ bookId: 1 }).expect(401);
      await ctx.http().get('/borrow-requests').expect(401);
    });

    it('creates a REQUESTED row for the caller with a title snapshot and untouched stock', async () => {
      const response = await ctx
        .http()
        .post('/borrow-requests')
        .set(bearer(await ctx.patron()))
        .send({ bookId: 1, userId: 3, status: 'RETURNED', fineAmount: 500 });

      expect(response.status).toBe(201);
      expect(stored()).toMatchObject({
        userId: PATRON_ID,
        bookId: 1,
        bookTitle: 'Dune',
        bookAuthor: 'Frank Herbert',
        status: BorrowStatus.REQUESTED,
        fineAmount: 0,
      });
      expect(dune().availableCopies).toBe(2);
    });

    it('answers 404 for an unknown book and 400 for a malformed id', async () => {
      await request(99).then((res) => expect(res.status).toBe(404));
      await request('one' as unknown as number).then((res) =>
        expect(res.status).toBe(400),
      );
    });

    it('answers 409 for a duplicate open request', async () => {
      await request();
      await request().then((res) => {
        expect(res.status).toBe(409);
        expect(res.body.message).toMatch(/already have an open request/);
      });
    });

    it('answers 409 when no copy is on the shelf', async () => {
      dune().availableCopies = 0;
      await request().then((res) => expect(res.status).toBe(409));
      expect(ctx.db.borrowRequest.rows).toHaveLength(0);
    });

    it('caps a patron at five open requests', async () => {
      for (let id = 3; id <= 7; id++) {
        ctx.db.book.rows.push({
          id,
          title: `Extra ${id}`,
          author: 'Anon',
          isbn: `978-0-000-0000${id}-0`,
          totalCopies: 1,
          availableCopies: 1,
          genreId: 1,
        });
      }
      for (const bookId of [1, 2, 3, 4, 5]) {
        await request(bookId).then((res) => expect(res.status).toBe(201));
      }
      await request(6).then((res) => {
        expect(res.status).toBe(409);
        expect(res.body.message).toMatch(/at most 5/);
      });
    });
  });

  describe('who may move a request', () => {
    it('keeps every status change except cancel away from patrons', async () => {
      await request();
      const token = await ctx.patron();
      await ctx
        .http()
        .patch('/borrow-requests/1')
        .set(bearer(token))
        .send({ status: 'APPROVED' })
        .expect(403);
      await ctx
        .http()
        .patch('/admin/borrow-requests/1')
        .set(bearer(token))
        .send({ status: 'APPROVED' })
        .expect(403);
      expect(stored().status).toBe(BorrowStatus.REQUESTED);
      expect(dune().availableCopies).toBe(2);
    });

    it('lets the owner cancel and hides the request from everyone else', async () => {
      await request();
      await ctx
        .http()
        .patch('/borrow-requests/1')
        .set(bearer(await ctx.otherPatron()))
        .send({ status: 'CANCELLED' })
        .expect(404);
      await ctx
        .http()
        .patch('/borrow-requests/1')
        .set(bearer(await ctx.patron()))
        .send({ status: 'CANCELLED' })
        .expect(200);
      expect(stored().status).toBe(BorrowStatus.CANCELLED);
    });

    it('lists only the callers requests to a patron and all of them to a librarian', async () => {
      await request(1);
      await request(2, await ctx.otherPatron());

      const mine = await ctx
        .http()
        .get('/borrow-requests')
        .set(bearer(await ctx.patron()))
        .expect(200);
      expect(mine.body).toHaveLength(1);
      const all = await ctx
        .http()
        .get('/admin/borrow-requests')
        .set(bearer(await ctx.librarian()))
        .expect(200);
      expect(all.body).toHaveLength(2);
      expect(all.body[0].user).toEqual(
        expect.objectContaining({ email: expect.any(String) }),
      );
    });
  });

  describe('lifecycle and stock', () => {
    it('holds a copy on approval, hands over with a due date and returns it', async () => {
      await request();

      await move(1, 'APPROVED').then((res) => expect(res.status).toBe(200));
      expect(dune().availableCopies).toBe(1);

      const before = Date.now();
      await move(1, 'BORROWED', { loanDays: 7 }).then((res) =>
        expect(res.status).toBe(200),
      );
      const due = stored().dueDate.getTime();
      expect(due).toBeGreaterThanOrEqual(before + 7 * 24 * HOUR - 5000);
      expect(due).toBeLessThanOrEqual(Date.now() + 7 * 24 * HOUR + 5000);

      const returned = await move(1, 'RETURNED');
      expect(returned.status).toBe(200);
      expect(returned.body.status).toBe(BorrowStatus.RETURNED);
      expect(dune().availableCopies).toBe(2);
    });

    it('releases the held copy when an approved request is cancelled', async () => {
      await request();
      await move(1, 'APPROVED');
      expect(dune().availableCopies).toBe(1);
      await move(1, 'CANCELLED').then((res) => expect(res.status).toBe(200));
      expect(dune().availableCopies).toBe(2);
    });

    it('refuses to approve once the shelf is empty and never goes below zero', async () => {
      await request();
      dune().availableCopies = 0;
      await move(1, 'APPROVED').then((res) => expect(res.status).toBe(409));
      expect(dune().availableCopies).toBe(0);
    });

    it.each([
      ['REQUESTED', 'RETURNED'],
      ['REQUESTED', 'BORROWED'],
      ['CANCELLED', 'APPROVED'],
      ['RETURNED', 'APPROVED'],
      ['APPROVED', 'RETURNED'],
    ])('answers 409 for the illegal move %s to %s', async (from, to) => {
      await request();
      stored().status = from;
      await move(1, to).then((res) => expect(res.status).toBe(409));
      expect(stored().status).toBe(from);
    });

    it('answers 409 when a second librarian repeats a move that already happened', async () => {
      await request();
      await move(1, 'APPROVED').then((res) => expect(res.status).toBe(200));
      await move(1, 'APPROVED').then((res) => expect(res.status).toBe(409));
      expect(dune().availableCopies).toBe(1);
    });

    it('validates the body: unknown status, loanDays range and loanDays on the wrong move', async () => {
      await request();
      await move(1, 'LOST').then((res) => expect(res.status).toBe(400));
      await move(1, 'APPROVED', { loanDays: 5 }).then((res) =>
        expect(res.status).toBe(400),
      );
      await move(1, 'APPROVED');
      await move(1, 'BORROWED', { loanDays: 0 }).then((res) =>
        expect(res.status).toBe(400),
      );
      await move(1, 'BORROWED', { loanDays: 61 }).then((res) =>
        expect(res.status).toBe(400),
      );
      await move(404, 'APPROVED').then((res) => expect(res.status).toBe(404));
    });
  });

  describe('fine calculation', () => {
    it('charges nothing for an on time return', async () => {
      await lendOut();
      const response = await move(1, 'RETURNED');
      expect(response.body.fineAmount).toBe(0);
      expect(stored().returnDate).toBeInstanceOf(Date);
    });

    it('charges 30 for a loan returned 49 hours late (three started days)', async () => {
      await lendOut();
      stored().dueDate = new Date(Date.now() - 49 * HOUR);
      const response = await move(1, 'RETURNED');
      expect(response.status).toBe(200);
      expect(response.body.fineAmount).toBe(30);
      expect(stored().fineAmount).toBe(30);
    });

    it('charges a full day for a return one hour late', async () => {
      await lendOut();
      stored().dueDate = new Date(Date.now() - HOUR);
      expect((await move(1, 'RETURNED')).body.fineAmount).toBe(10);
    });

    it('ignores a fine, due date or return date sent by the client', async () => {
      await lendOut();
      stored().dueDate = new Date(Date.now() - 49 * HOUR);
      const response = await move(1, 'RETURNED', {
        fineAmount: 0,
        dueDate: '2099-01-01',
        returnDate: '2020-01-01',
      });
      expect(response.body.fineAmount).toBe(30);
      expect(stored().returnDate.getFullYear()).toBe(new Date().getFullYear());
    });

    it('marks a loan OVERDUE when a list is read and still fines it on return', async () => {
      await lendOut();
      stored().dueDate = new Date(Date.now() - 25 * HOUR);

      const list = await ctx
        .http()
        .get('/admin/borrow-requests')
        .set(bearer(await ctx.librarian()))
        .expect(200);
      expect(list.body[0].status).toBe(BorrowStatus.OVERDUE);

      const returned = await move(1, 'RETURNED');
      expect(returned.body.fineAmount).toBe(20);
      expect(dune().availableCopies).toBe(2);
    });
  });
});
