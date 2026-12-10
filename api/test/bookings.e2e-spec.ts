import {
  OTHER_PATRON_ID,
  PATRON_ID,
  TestContext,
  bearer,
  createTestApp,
  daysFromNow,
} from './support/test-app';

// Study space bookings through the whole request chain: overlap detection,
// the booking window rules, ownership and the public availability feed
describe('Space bookings (e2e)', () => {
  let ctx: TestContext;
  const day = daysFromNow(3);
  const slot = (startTime: string, endTime: string, extra = {}) => ({
    spaceId: 1,
    date: day,
    startTime,
    endTime,
    ...extra,
  });

  const book = async (body: object, token?: string) =>
    ctx
      .http()
      .post('/bookings')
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

  describe('authentication', () => {
    it('answers 401 on every patron booking route without a token', async () => {
      await ctx
        .http()
        .post('/bookings')
        .send(slot('14:00', '15:00'))
        .expect(401);
      await ctx.http().get('/bookings').expect(401);
      await ctx.http().patch('/bookings/1/cancel').expect(401);
    });

    it('serves the room list to everyone', async () => {
      const response = await ctx.http().get('/spaces').expect(200);
      expect(
        response.body.map((space: { name: string }) => space.name),
      ).toEqual(['Room A', 'Room B']);
    });
  });

  describe('overlap rejection', () => {
    beforeEach(async () => {
      await book(slot('14:00', '15:30')).then((res) =>
        expect(res.status).toBe(201),
      );
    });

    it.each([
      ['the exact same slot', '14:00', '15:30'],
      ['a slot that runs into the start', '13:00', '14:30'],
      ['a slot that runs into the end', '15:00', '16:00'],
      ['a slot inside the booked one', '14:30', '15:00'],
      ['a slot that swallows the booked one', '13:00', '16:30'],
    ])(
      'answers 409 for %s and names the taken slot',
      async (_label, start, end) => {
        const response = await book(
          slot(start, end),
          await ctx.otherPatron(),
        ).then((res) => res);
        expect(response.status).toBe(409);
        expect(response.body.message).toMatch(
          /already booked from 14:00 to 15:30/,
        );
        expect(ctx.db.booking.rows).toHaveLength(1);
      },
    );

    it.each([
      ['starts the moment the first one ends', '15:30', '16:30'],
      ['ends the moment the first one starts', '13:00', '14:00'],
    ])('allows a slot that %s', async (_label, start, end) => {
      await book(slot(start, end), await ctx.otherPatron()).then((res) =>
        expect(res.status).toBe(201),
      );
      expect(ctx.db.booking.rows).toHaveLength(2);
    });

    it('allows the same time in another room or on another day', async () => {
      await book(
        slot('14:00', '15:30', { spaceId: 2 }),
        await ctx.otherPatron(),
      ).then((res) => expect(res.status).toBe(201));
      await book(slot('14:00', '15:30', { date: daysFromNow(4) })).then((res) =>
        expect(res.status).toBe(201),
      );
    });

    it('frees the slot again once the booking is cancelled', async () => {
      await ctx
        .http()
        .patch('/bookings/1/cancel')
        .set(bearer(await ctx.patron()))
        .expect(200);
      await book(slot('14:00', '15:30'), await ctx.otherPatron()).then((res) =>
        expect(res.status).toBe(201),
      );
    });
  });

  describe('booking window rules', () => {
    it.each([
      ['a date in the past', slot('14:00', '15:00', { date: '2020-01-01' })],
      [
        'a date more than 60 days ahead',
        slot('14:00', '15:00', { date: daysFromNow(90) }),
      ],
      [
        'an impossible calendar date',
        slot('14:00', '15:00', { date: '2026-02-30' }),
      ],
      ['a start before opening', slot('07:00', '08:30')],
      ['an end after closing', slot('19:00', '20:30')],
      ['an end before the start', slot('15:00', '14:00')],
      ['a session shorter than 30 minutes', slot('14:00', '14:15')],
      ['a session longer than 4 hours', slot('09:00', '14:00')],
      ['a malformed time', slot('2pm', '3pm')],
    ])('answers 400 for %s', async (_label, body) => {
      await book(body).then((res) => expect(res.status).toBe(400));
      expect(ctx.db.booking.rows).toHaveLength(0);
    });

    it('answers 404 for an unknown room and 400 for a non numeric one', async () => {
      await book(slot('14:00', '15:00', { spaceId: 99 })).then((res) =>
        expect(res.status).toBe(404),
      );
      await book(slot('14:00', '15:00', { spaceId: 'room' })).then((res) =>
        expect(res.status).toBe(400),
      );
    });
  });

  describe('ownership', () => {
    it('books for the signed in user even when the body names someone else', async () => {
      const response = await book(
        slot('10:00', '11:00', {
          userId: OTHER_PATRON_ID,
          status: 'CANCELLED',
        }),
      );
      expect(response.status).toBe(201);
      expect(ctx.db.booking.rows[0]).toMatchObject({
        userId: PATRON_ID,
        status: 'CONFIRMED',
      });
      expect(response.body.date).toBe(day);
    });

    it('lists only the callers own bookings', async () => {
      await book(slot('10:00', '11:00'));
      await book(slot('12:00', '13:00'), await ctx.otherPatron());

      const mine = await ctx
        .http()
        .get('/bookings')
        .set(bearer(await ctx.patron()))
        .expect(200);
      expect(mine.body).toHaveLength(1);
      expect(mine.body[0].startTime).toBe('10:00');
    });

    it('hides another patrons booking behind 404 and leaves it confirmed', async () => {
      await book(slot('10:00', '11:00'));
      await ctx
        .http()
        .patch('/bookings/1/cancel')
        .set(bearer(await ctx.otherPatron()))
        .expect(404);
      expect(ctx.db.booking.rows[0].status).toBe('CONFIRMED');
    });

    it('lets the owner cancel once and answers 409 the second time', async () => {
      await book(slot('10:00', '11:00'));
      const token = await ctx.patron();
      await ctx
        .http()
        .patch('/bookings/1/cancel')
        .set(bearer(token))
        .expect(200);
      await ctx
        .http()
        .patch('/bookings/1/cancel')
        .set(bearer(token))
        .expect(409);
      expect(ctx.db.booking.rows[0].status).toBe('CANCELLED');
    });

    it('lets a librarian see every booking and cancel any of them', async () => {
      await book(slot('10:00', '11:00'));
      await book(slot('12:00', '13:00'), await ctx.otherPatron());
      const token = await ctx.librarian();

      const all = await ctx
        .http()
        .get('/admin/bookings')
        .set(bearer(token))
        .expect(200);
      expect(all.body).toHaveLength(2);
      await ctx
        .http()
        .patch('/admin/bookings/2/cancel')
        .set(bearer(token))
        .expect(200);
      expect(ctx.db.booking.rows[1].status).toBe('CANCELLED');
    });
  });

  describe('public availability feed', () => {
    const feed = (query: string) =>
      ctx.http().get(`/bookings/availability?${query}`);
    const monday = (() => {
      const date = new Date(`${day}T00:00:00.000Z`);
      date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
      return date.toISOString().slice(0, 10);
    })();

    it('needs no token and returns only date and time ranges', async () => {
      await book(slot('14:00', '15:30'));
      const response = await feed(`spaceId=1&weekStart=${monday}`).expect(200);

      expect(response.body.slots).toEqual([
        { date: day, startTime: '14:00', endTime: '15:30' },
      ]);
      const text = JSON.stringify(response.body);
      for (const secret of [
        'Paul',
        'patron@example.com',
        'userId',
        '"id"',
        'status',
      ]) {
        expect(text).not.toContain(secret);
      }
    });

    it('leaves out cancelled bookings, other rooms and other weeks', async () => {
      await book(slot('09:00', '10:00'));
      await book(slot('11:00', '12:00', { spaceId: 2 }));
      await book(slot('13:00', '14:00', { date: daysFromNow(20) }));
      await book(slot('15:00', '16:00'));
      await ctx
        .http()
        .patch('/bookings/4/cancel')
        .set(bearer(await ctx.patron()))
        .expect(200);

      const response = await feed(`spaceId=1&weekStart=${monday}`).expect(200);
      expect(
        response.body.slots.map((s: { startTime: string }) => s.startTime),
      ).toEqual(['09:00']);
    });

    it('validates its query string', async () => {
      await feed('spaceId=1').expect(400);
      await feed(`weekStart=${monday}`).expect(400);
      await feed(`spaceId=abc&weekStart=${monday}`).expect(400);
      await feed('spaceId=1&weekStart=12-07-2026').expect(400);
      await feed('spaceId=1&weekStart=2026-02-30').expect(400);
      await feed(`spaceId=99&weekStart=${monday}`).expect(404);
    });
  });
});
