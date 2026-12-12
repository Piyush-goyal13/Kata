import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { JwtAuthGuard } from './jwt-auth.guard.js';

/**
 * Helper: build a minimal mock ExecutionContext with the given HTTP headers.
 */
function createMockContext(
  headers: Record<string, string> = {},
): ExecutionContext {
  const req = { headers };
  return {
    switchToHttp: () => ({
      getRequest: () => req,
      getResponse: () => ({}),
      getNext: () => vi.fn(),
    }),
    getClass: () => Object,
    getHandler: () => vi.fn(),
    getArgs: () => [],
    getArgByIndex: () => null,
    getType: () => 'http' as const,
    switchToRpc: () => ({}) as any,
    switchToWs: () => ({}) as any,
  } as unknown as ExecutionContext;
}

describe('JwtAuthGuard', () => {
  let guard: JwtAuthGuard;

  beforeEach(() => {
    guard = new JwtAuthGuard();
  });

  it('should be defined', () => {
    expect(guard).toBeDefined();
  });

  it('should extend AuthGuard("jwt")', () => {
    const JwtGuardBase = AuthGuard('jwt');
    expect(guard).toBeInstanceOf(JwtGuardBase);
  });

  describe('canActivate', () => {
    let parentCanActivateSpy: ReturnType<typeof vi.spyOn>;

    afterEach(() => {
      parentCanActivateSpy?.mockRestore();
    });

    it('should allow request with a valid JWT token', async () => {
      const context = createMockContext({
        authorization: 'Bearer valid-jwt-token',
      });

      // Mock the parent AuthGuard's canActivate to simulate passport accepting the token
      const parentProto = Object.getPrototypeOf(
        Object.getPrototypeOf(guard),
      );
      parentCanActivateSpy = vi
        .spyOn(parentProto, 'canActivate')
        .mockResolvedValue(true);

      const result = await guard.canActivate(context);

      expect(result).toBe(true);
    });

    it('should reject request with 401 when no token is provided', async () => {
      const context = createMockContext({}); // No Authorization header

      const parentProto = Object.getPrototypeOf(
        Object.getPrototypeOf(guard),
      );
      parentCanActivateSpy = vi
        .spyOn(parentProto, 'canActivate')
        .mockRejectedValue(new UnauthorizedException());

      await expect(guard.canActivate(context)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('should reject request with 401 when token is expired or invalid', async () => {
      const context = createMockContext({
        authorization: 'Bearer expired-or-invalid-token',
      });

      const parentProto = Object.getPrototypeOf(
        Object.getPrototypeOf(guard),
      );
      parentCanActivateSpy = vi
        .spyOn(parentProto, 'canActivate')
        .mockRejectedValue(new UnauthorizedException());

      await expect(guard.canActivate(context)).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });
});
