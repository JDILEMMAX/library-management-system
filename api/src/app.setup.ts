import { INestApplication, ValidationPipe } from '@nestjs/common';

// Turns CLIENT_ORIGIN, a comma separated list of web origins, into an array.
// Blank entries and a trailing slash are ignored because a browser never sends one
export function parseAllowedOrigins(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

// The one place that decides how every request is validated and which origins
// may call the API. main.ts uses it and so do the end-to-end tests, so the
// tested request chain is the same one that runs in production.
// With CLIENT_ORIGIN set only those origins are allowed. Without it every origin
// is, which keeps local development and the test suites working
export function configureApp(app: INestApplication): void {
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  const origins = parseAllowedOrigins(process.env.CLIENT_ORIGIN);
  app.enableCors({ origin: origins.length > 0 ? origins : true });
}
