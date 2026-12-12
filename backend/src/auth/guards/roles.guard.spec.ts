import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard.js';

/**
 * Build a minimal mock ExecutionContext whose request carries the given user.
 */
function createMockContext(user?: { role: string }): ExecutionContext {
  const req = { user };
  return {
    switchToHttp: () => ({
      getRequest: () => req,
    }),
    getHandler: () => vi.fn(),
    getClass: () => Object,
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
  let guard: RolesGuard;
  let reflector: Reflector;

  beforeEach(() => {
    reflector = new Reflector();
    guard = new RolesGuard(reflector);
  });

  it('should be defined', () => {
    expect(guard).toBeDefined();
  });

  describe('canActivate', () => {
    it('should allow access when no roles are required (no @Roles decorator)', () => {
      // Reflector returns undefined when no metadata is set on the route
      vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);

      const context = createMockContext({ role: 'USER' });
      const result = guard.canActivate(context);

      expect(result).toBe(true);
    });

    it('should allow access when user has the required role', () => {
      vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['ADMIN']);

      const context = createMockContext({ role: 'ADMIN' });
      const result = guard.canActivate(context);

      expect(result).toBe(true);
    });

    it('should deny access with ForbiddenException when user lacks the required role', () => {
      vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['ADMIN']);

      const context = createMockContext({ role: 'USER' });

      expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
    });

    it('should handle multiple required roles correctly', () => {
      vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue([
        'ADMIN',
        'MODERATOR',
      ]);

      // User with one of the allowed roles should pass
      const adminCtx = createMockContext({ role: 'ADMIN' });
      expect(guard.canActivate(adminCtx)).toBe(true);

      // User with the other allowed role should also pass
      const modCtx = createMockContext({ role: 'MODERATOR' });
      expect(guard.canActivate(modCtx)).toBe(true);

      // User without any of the allowed roles should be denied
      const userCtx = createMockContext({ role: 'USER' });
      expect(() => guard.canActivate(userCtx)).toThrow(ForbiddenException);
    });
  });
});
