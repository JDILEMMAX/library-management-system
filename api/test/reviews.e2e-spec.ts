import {
  PATRON_ID,
  TestContext,
  bearer,
  createTestApp,
} from './support/test-app';

// Book reviews through the whole request chain: one per reader, validated
// ratings and who may delete what
describe('Book reviews (e2e)', () => {
  let ctx: TestContext;

  const post = async (bookId: number | string, body: object, token?: string) =>
    ctx
      .http()
      .post(`/books/${bookId}/reviews`)
      .set(bearer(token ?? (await ctx.patron())))
      .send(body);

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx.close();
  });

  beforeEach(() => {
    ctx.db.reset();
  });

  it('answers 401 without a token on both write routes', async () => {
    await ctx.http().post('/books/1/reviews').send({ rating: 5 }).expect(401);
    await ctx.http().delete('/reviews/1').expect(401);
  });

  it('stores a review for the caller, trims the comment and shows only the name', async () => {
    const response = await post(1, {
      rating: 4,
      comment: '  A vivid read  ',
      userId: 3,
      bookId: 2,
    });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      rating: 4,
      comment: 'A vivid read',
      bookId: 1,
      userId: PATRON_ID,
      user: { name: 'Paul Patron' },
    });
    expect(JSON.stringify(response.body)).not.toContain('patron@example.com');
    expect(ctx.db.review.rows).toHaveLength(1);
  });

  it('accepts a review without a comment and stores null', async () => {
    await post(1, { rating: 5 }).then((res) => expect(res.status).toBe(201));
    await post(2, { rating: 3, comment: '   ' }).then((res) =>
      expect(res.status).toBe(201),
    );
    expect(ctx.db.review.rows.map((row) => row.comment)).toEqual([null, null]);
  });

  it('answers 409 when the same reader reviews the same book twice', async () => {
    await post(1, { rating: 5 });
    const again = await post(1, { rating: 1 });

    expect(again.status).toBe(409);
    expect(again.body.message).toMatch(/already reviewed/);
    expect(ctx.db.review.rows).toHaveLength(1);
    expect(ctx.db.review.rows[0].rating).toBe(5);
  });

  it('lets different readers review the same book and one reader review different books', async () => {
    await post(1, { rating: 5 }).then((res) => expect(res.status).toBe(201));
    await post(1, { rating: 3 }, await ctx.otherPatron()).then((res) =>
      expect(res.status).toBe(201),
    );
    await post(2, { rating: 4 }).then((res) => expect(res.status).toBe(201));
  });

  it.each([
    ['rating 0', { rating: 0 }],
    ['rating 6', { rating: 6 }],
    ['a fractional rating', { rating: 2.5 }],
    ['a string rating', { rating: '5' }],
    ['a missing rating', { comment: 'No stars' }],
    [
      'a comment over 1000 characters',
      { rating: 3, comment: 'x'.repeat(1001) },
    ],
  ])('answers 400 for %s', async (_label, body) => {
    await post(1, body).then((res) => expect(res.status).toBe(400));
    expect(ctx.db.review.rows).toHaveLength(0);
  });

  it('answers 404 for an unknown book and 400 for a malformed id', async () => {
    await post(99, { rating: 5 }).then((res) => expect(res.status).toBe(404));
    await post('abc', { rating: 5 }).then((res) =>
      expect(res.status).toBe(400),
    );
  });

  it('shows the reviews on the public book page without any private field', async () => {
    await post(1, { rating: 4, comment: 'Great' });
    const book = await ctx.http().get('/books/1').expect(200);

    expect(book.body.reviews).toHaveLength(1);
    expect(book.body.reviews[0].user).toEqual({ name: 'Paul Patron' });
    const text = JSON.stringify(book.body.reviews);
    expect(text).not.toContain('@');
    expect(text).not.toContain('password');
  });

  describe('deleting', () => {
    beforeEach(async () => {
      await post(1, { rating: 4 });
    });

    it('lets the author delete their own review', async () => {
      await ctx
        .http()
        .delete('/reviews/1')
        .set(bearer(await ctx.patron()))
        .expect(200);
      expect(ctx.db.review.rows).toHaveLength(0);
    });

    it('answers 403 when another patron tries and keeps the review', async () => {
      const response = await ctx
        .http()
        .delete('/reviews/1')
        .set(bearer(await ctx.otherPatron()));
      expect(response.status).toBe(403);
      expect(ctx.db.review.rows).toHaveLength(1);
    });

    it('lets a librarian moderate any review', async () => {
      await ctx
        .http()
        .delete('/reviews/1')
        .set(bearer(await ctx.librarian()))
        .expect(200);
      expect(ctx.db.review.rows).toHaveLength(0);
    });

    it('answers 404 for an unknown review and 400 for a malformed id', async () => {
      const token = await ctx.librarian();
      await ctx.http().delete('/reviews/99').set(bearer(token)).expect(404);
      await ctx.http().delete('/reviews/abc').set(bearer(token)).expect(400);
    });

    it('lets the reader review again after deleting', async () => {
      await ctx
        .http()
        .delete('/reviews/1')
        .set(bearer(await ctx.patron()))
        .expect(200);
      await post(1, { rating: 2 }).then((res) => expect(res.status).toBe(201));
    });
  });
});
