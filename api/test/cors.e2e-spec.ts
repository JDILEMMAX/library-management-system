import { TestContext, createTestApp } from './support/test-app';

// Which browser origins may call the API, decided by CLIENT_ORIGIN
describe('CORS (e2e)', () => {
  const original = process.env.CLIENT_ORIGIN;
  let ctx: TestContext | undefined;

  const boot = async (value: string | undefined) => {
    if (value === undefined) delete process.env.CLIENT_ORIGIN;
    else process.env.CLIENT_ORIGIN = value;
    ctx = await createTestApp();
    return ctx;
  };

  const callFrom = (origin: string) =>
    ctx!.http().get('/books').set('Origin', origin);

  afterEach(async () => {
    await ctx?.close();
    ctx = undefined;
  });

  afterAll(() => {
    if (original === undefined) delete process.env.CLIENT_ORIGIN;
    else process.env.CLIENT_ORIGIN = original;
  });

  it('allows any origin when CLIENT_ORIGIN is not set', async () => {
    await boot(undefined);
    const response = await callFrom('http://localhost:5173').expect(200);
    expect(response.headers['access-control-allow-origin']).toBe(
      'http://localhost:5173',
    );
  });

  it('allows only the listed origin when CLIENT_ORIGIN is set', async () => {
    await boot('https://app.example.com');

    const allowed = await callFrom('https://app.example.com').expect(200);
    expect(allowed.headers['access-control-allow-origin']).toBe(
      'https://app.example.com',
    );

    const blocked = await callFrom('https://evil.example.com').expect(200);
    expect(blocked.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('accepts several comma separated origins and ignores spaces and a trailing slash', async () => {
    await boot(' https://app.example.com/ , http://localhost:5173 ,');

    for (const origin of ['https://app.example.com', 'http://localhost:5173']) {
      const response = await callFrom(origin).expect(200);
      expect(response.headers['access-control-allow-origin']).toBe(origin);
    }
    const blocked = await callFrom('https://evil.example.com');
    expect(blocked.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('answers a preflight for a listed origin and refuses an unlisted one', async () => {
    await boot('https://app.example.com');

    const ok = await ctx!
      .http()
      .options('/bookings')
      .set('Origin', 'https://app.example.com')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'authorization,content-type');
    expect(ok.status).toBe(204);
    expect(ok.headers['access-control-allow-origin']).toBe(
      'https://app.example.com',
    );

    const refused = await ctx!
      .http()
      .options('/bookings')
      .set('Origin', 'https://evil.example.com')
      .set('Access-Control-Request-Method', 'POST');
    expect(refused.headers['access-control-allow-origin']).toBeUndefined();
  });
});
