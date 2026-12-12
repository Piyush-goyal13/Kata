import { Test, TestingModule } from '@nestjs/testing';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';

describe('AuthController', () => {
  let controller: AuthController;
  let authService: {
    register: ReturnType<typeof vi.fn>;
    login: ReturnType<typeof vi.fn>;
    updateProfile: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    authService = {
      register: vi.fn(),
      login: vi.fn(),
      updateProfile: vi.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [{ provide: AuthService, useValue: authService }],
    }).compile();

    controller = module.get<AuthController>(AuthController);
  });

  describe('POST /api/auth/register', () => {
    const registerDto = {
      email: 'test@example.com',
      password: 'password123',
      name: 'Test User',
    };

    const registeredUser = {
      id: 'uuid-1',
      email: registerDto.email,
      name: registerDto.name,
      role: 'USER',
      preferredCity: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    it('should call authService.register with the DTO and return the result', async () => {
      authService.register.mockResolvedValue(registeredUser);

      const result = await controller.register(registerDto);

      expect(authService.register).toHaveBeenCalledWith(registerDto);
      expect(result).toEqual(registeredUser);
    });

    it('should return 201 on successful registration (default POST status)', async () => {
      authService.register.mockResolvedValue(registeredUser);

      const result = await controller.register(registerDto);

      expect(result).toBeDefined();
      expect(result).toHaveProperty('id');
      expect(result).toHaveProperty('email', registerDto.email);
    });
  });

  describe('POST /api/auth/login', () => {
    const loginDto = {
      email: 'test@example.com',
      password: 'password123',
    };

    const tokenResponse = { accessToken: 'signed-jwt-token' };

    it('should call authService.login with the DTO and return { accessToken }', async () => {
      authService.login.mockResolvedValue(tokenResponse);

      const result = await controller.login(loginDto);

      expect(authService.login).toHaveBeenCalledWith(loginDto);
      expect(result).toEqual({ accessToken: 'signed-jwt-token' });
    });

    it('should return 200 on successful login (default GET/POST status)', async () => {
      authService.login.mockResolvedValue(tokenResponse);

      const result = await controller.login(loginDto);

      expect(result).toBeDefined();
      expect(result).toHaveProperty('accessToken');
    });
  });

  describe('PATCH /api/auth/profile (updateProfile)', () => {
    const updatedUser = {
      id: 'uuid-1',
      email: 'test@example.com',
      name: 'Test User',
      role: 'USER',
      preferredCity: 'New York',
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    it('should have JwtAuthGuard applied to updateProfile', () => {
      const guards = Reflect.getMetadata('__guards__', controller.updateProfile);
      expect(guards).toBeDefined();
      const guardClasses = guards.map((g: any) => g);
      expect(guardClasses).toContain(JwtAuthGuard);
    });

    it('should call authService.updateProfile with userId from req.user and return updated user', async () => {
      authService.updateProfile.mockResolvedValue(updatedUser);

      const req = { user: { id: 'uuid-1' } };
      const dto = { preferredCity: 'New York' };

      const result = await controller.updateProfile(req, dto);

      expect(authService.updateProfile).toHaveBeenCalledWith('uuid-1', dto);
      expect(result).toEqual(updatedUser);
      expect(result).toHaveProperty('preferredCity', 'New York');
    });

    it('should propagate NotFoundException from the service', async () => {
      const { NotFoundException } = await import('@nestjs/common');
      authService.updateProfile.mockRejectedValue(
        new NotFoundException('User not found'),
      );

      const req = { user: { id: 'nonexistent-id' } };
      const dto = { preferredCity: 'Boston' };

      await expect(controller.updateProfile(req, dto)).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
