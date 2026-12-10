import { INestApplication, ValidationPipe } from '@nestjs/common';

// The one place that decides how every request is validated and which origins
// may call the API. main.ts uses it and so do the end-to-end tests, so the
// tested request chain is the same one that runs in production
export function configureApp(app: INestApplication): void {
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.enableCors();
}
