import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '@prisma/client';
import { Roles } from './roles.decorator';
import { RolesGuard } from './roles.guard';

class Sample {
  @Roles(Role.LIBRARIAN)
  restricted() {}

  open() {}
}

function contextFor(handler: () => void, user?: { role: Role }) {
  return {
    getHandler: () => handler,
    getClass: () => Sample,
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
  const guard = new RolesGuard(new Reflector());
  const sample = new Sample();

  it('allows routes without a @Roles tag', () => {
    expect(guard.canActivate(contextFor(sample.open))).toBe(true);
  });

  it('allows a librarian on a librarian route', () => {
    const context = contextFor(sample.restricted, { role: Role.LIBRARIAN });
    expect(guard.canActivate(context)).toBe(true);
  });

  it('denies a patron on a librarian route', () => {
    const context = contextFor(sample.restricted, { role: Role.PATRON });
    expect(guard.canActivate(context)).toBe(false);
  });

  it('fails closed when no user is attached to the request', () => {
    expect(guard.canActivate(contextFor(sample.restricted))).toBe(false);
  });
});
