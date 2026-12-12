import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

vi.mock('bcrypt', () => ({
  hash: vi.fn(),
  compare: vi.fn(),
}));

const mockHash = bcrypt.hash as unknown as ReturnType<typeof vi.fn>;
const mockCompare = bcrypt.compare as unknown as ReturnType<typeof vi.fn>;

describe('AuthService', () => {
  let authService: AuthService;
  let prisma: {
    user: {
      create: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
  };
  let jwt: { signAsync: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    prisma = {
      user: {
        create: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
      },
    };

    jwt = {
      signAsync: vi.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: JwtService, useValue: jwt },
      ],
    }).compile();

    authService = module.get<AuthService>(AuthService);

    vi.clearAllMocks();
  });

  describe('register', () => {
    const registerDto = {
      email: 'test@example.com',
      password: 'password123',
      name: 'Test User',
    };

    const hashedPassword = '$2b$10$hashedPasswordValue';

    const storedUser = {
      id: 'uuid-1',
      email: registerDto.email,
      password: hashedPassword,
      name: registerDto.name,
      role: 'USER',
      preferredCity: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    it('should create a new user with hashed password and return user without password', async () => {
      mockHash.mockResolvedValue(hashedPassword);
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockResolvedValue(storedUser);

      const result = await authService.register(registerDto);

      expect(result).not.toHaveProperty('password');
      expect(result).toHaveProperty('id', storedUser.id);
      expect(result).toHaveProperty('email', registerDto.email);
      expect(result).toHaveProperty('name', registerDto.name);
      expect(result).toHaveProperty('role', 'USER');
    });

    it('should hash the password with bcrypt before storing', async () => {
      mockHash.mockResolvedValue(hashedPassword);
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockResolvedValue(storedUser);

      await authService.register(registerDto);

      expect(mockHash).toHaveBeenCalledWith(registerDto.password, expect.any(Number));
      expect(prisma.user.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          email: registerDto.email,
          password: hashedPassword,
          name: registerDto.name,
        }),
      });
    });

    it('should throw ConflictException when email already exists', async () => {
      prisma.user.findUnique.mockResolvedValue(storedUser);

      await expect(authService.register(registerDto)).rejects.toThrow(
        ConflictException,
      );
    });
  });

  describe('login', () => {
    const loginDto = {
      email: 'test@example.com',
      password: 'password123',
    };

    const storedUser = {
      id: 'uuid-1',
      email: loginDto.email,
      password: '$2b$10$hashedPasswordValue',
      name: 'Test User',
      role: 'USER',
      preferredCity: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    it('should return a JWT token when credentials are valid', async () => {
      prisma.user.findUnique.mockResolvedValue(storedUser);
      mockCompare.mockResolvedValue(true);
      jwt.signAsync.mockResolvedValue('signed-jwt-token');

      const result = await authService.login(loginDto);

      expect(result).toEqual({ accessToken: 'signed-jwt-token' });
      expect(jwt.signAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          sub: storedUser.id,
          email: storedUser.email,
          role: storedUser.role,
        }),
      );
    });

    it('should throw UnauthorizedException when password is wrong', async () => {
      prisma.user.findUnique.mockResolvedValue(storedUser);
      mockCompare.mockResolvedValue(false);

      await expect(authService.login(loginDto)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('should throw UnauthorizedException when user does not exist', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(authService.login(loginDto)).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('updateProfile', () => {
    const userId = 'uuid-1';

    const storedUser = {
      id: userId,
      email: 'test@example.com',
      password: '$2b$10$hashedPasswordValue',
      name: 'Test User',
      role: 'USER',
      preferredCity: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    it('should update the preferred city and return user without password', async () => {
      const updatedUser = { ...storedUser, preferredCity: 'New York' };
      prisma.user.findUnique.mockResolvedValue(storedUser);
      prisma.user.update.mockResolvedValue(updatedUser);

      const result = await authService.updateProfile(userId, {
        preferredCity: 'New York',
      });

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: userId },
        data: { preferredCity: 'New York' },
      });
      expect(result).not.toHaveProperty('password');
      expect(result).toHaveProperty('preferredCity', 'New York');
    });

    it('should throw NotFoundException when user does not exist', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        authService.updateProfile('nonexistent-id', { preferredCity: 'Boston' }),
      ).rejects.toThrow(NotFoundException);

      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('should allow clearing the preferred city with undefined', async () => {
      const updatedUser = { ...storedUser, preferredCity: undefined };
      prisma.user.findUnique.mockResolvedValue(storedUser);
      prisma.user.update.mockResolvedValue(updatedUser);

      const result = await authService.updateProfile(userId, {});

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: userId },
        data: { preferredCity: undefined },
      });
      expect(result).not.toHaveProperty('password');
    });
  });
});
