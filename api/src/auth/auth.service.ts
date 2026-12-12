import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service.js';
import { RegisterDto } from './dto/register.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';
import { createHash, randomUUID } from 'crypto';

/** Fields needed to issue tokens for a user. */
type TokenUser = { id: string; roleName: string };

/** Tokens returned by login and refresh. */
export type AuthTokens = { accessToken: string; refreshToken: string };

/** bcrypt cost for password hashes. */
const BCRYPT_ROUNDS = 10;

/**
 * Hash compared against when the email is unknown, so a wrong email takes as
 * long as a wrong password and response time doesn't reveal which emails exist.
 */
const DUMMY_PASSWORD_HASH = bcrypt.hashSync('dummy-password', BCRYPT_ROUNDS);

/**
 * Handles sign-up, login and the token lifecycle.
 *
 * - Access token: short-lived JWT `{ sub, role }`, signed with `JWT_ACCESS_SECRET`.
 *   Sent by the client as `Authorization: Bearer <token>`.
 * - Refresh token: long-lived JWT `{ sub, jti }`, signed with `JWT_REFRESH_SECRET`.
 *   Each one has a `RefreshToken` row (`id` = `jti`) holding a sha256 hash of the
 *   token, so it can be revoked. Refresh tokens rotate: every use revokes the old
 *   one and issues a new pair.
 */
@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /**
   * Checks email and password and issues a new token pair.
   *
   * @throws UnauthorizedException if the email is unknown or the password is
   *   wrong. Both cases give the same message and take the same time.
   */
  async login(dto: LoginDto): Promise<AuthTokens> {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    // Always run bcrypt, even with no user, so timing doesn't leak which emails exist.
    const isPasswordValid = await bcrypt.compare(
      dto.password,
      user?.password ?? DUMMY_PASSWORD_HASH,
    );
    if (!user || !isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    return this.issueTokens({ id: user.id, roleName: user.roleName });
  }

  /**
   * Creates a user with a bcrypt-hashed password. New users get the default role.
   *
   * @returns the new user without the password hash.
   * @throws BadRequestException if `password` and `confirmPassword` differ.
   * @throws ConflictException if the email is already registered.
   */
  async register(dto: RegisterDto) {
    if (dto.password !== dto.confirmPassword) {
      throw new BadRequestException('Passwords do not match');
    }

    const exists = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
    if (exists) {
      throw new ConflictException('Email already in use');
    }

    const hash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);

    return this.prisma.user.create({
      data: { email: dto.email, name: dto.name, password: hash },
      select: {
        id: true,
        email: true,
        name: true,
        roleName: true,
        createdAt: true,
      },
    });
  }

  /**
   * Swaps a valid refresh token for a new token pair and revokes the old token.
   *
   * The refresh strategy has already checked the JWT signature and expiry;
   * this method checks the database row.
   *
   * If a token that was already revoked is used again, it was likely stolen, so
   * every active refresh token of that user is revoked (logout everywhere).
   *
   * @param userId `sub` from the refresh JWT.
   * @param jti `jti` from the refresh JWT (the `RefreshToken.id`).
   * @param rawToken the refresh JWT as sent by the client.
   * @throws UnauthorizedException if the token is unknown, revoked, expired,
   *   does not match the stored hash, or the user no longer exists.
   */
  async refresh(
    userId: string,
    jti: string,
    rawToken: string,
  ): Promise<AuthTokens> {
    const row = await this.prisma.refreshToken.findUnique({
      where: { id: jti },
    });
    if (!row || row.userId !== userId) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (row.revokedAt) {
      // Reuse of an old token: assume it was stolen, log out everywhere.
      await this.prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (row.token !== this.hashToken(rawToken) || row.expiresAt < new Date()) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    // Revoke the old token. The count check stops two refreshes racing with the same token.
    const { count } = await this.prisma.refreshToken.updateMany({
      where: { id: jti, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (count === 0) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, roleName: true },
    });
    if (!user) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    return this.issueTokens(user);
  }

  /**
   * Revokes one refresh token (this device only). Does nothing if it is
   * already revoked or does not belong to the user.
   *
   * Access tokens can't be revoked; they stay valid until they expire.
   */
  async logout(userId: string, jti: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { id: jti, userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /** Issues a new access token and a new stored refresh token. */
  private async issueTokens(user: TokenUser): Promise<AuthTokens> {
    const [accessToken, refreshToken] = await Promise.all([
      this.createAccessToken(user),
      this.createRefreshToken(user.id),
    ]);
    return { accessToken, refreshToken };
  }

  /** Signs an access JWT `{ sub, role }` that lasts `JWT_ACCESS_EXPIRATION` seconds. */
  private createAccessToken(user: TokenUser): Promise<string> {
    return this.jwt.signAsync(
      { sub: user.id, role: user.roleName },
      {
        secret: this.config.get('JWT_ACCESS_SECRET', { infer: true }),
        expiresIn: this.config.get('JWT_ACCESS_EXPIRATION', { infer: true }),
      },
    );
  }

  /**
   * Signs a refresh JWT `{ sub, jti }` and stores its hash in a new
   * `RefreshToken` row whose id is the `jti`.
   *
   * @returns the raw token. Only its hash is stored, so this is the only copy.
   */
  private async createRefreshToken(userId: string): Promise<string> {
    const id = randomUUID();
    const expiresInSeconds = this.config.get('JWT_REFRESH_EXPIRATION', {
      infer: true,
    });

    const token = await this.jwt.signAsync(
      { sub: userId, jti: id },
      {
        secret: this.config.get('JWT_REFRESH_SECRET', { infer: true }),
        expiresIn: expiresInSeconds,
      },
    );

    await this.prisma.refreshToken.create({
      data: {
        id,
        userId,
        token: this.hashToken(token),
        expiresAt: new Date(Date.now() + expiresInSeconds * 1000),
      },
    });

    return token;
  }

  /**
   * sha256 hex of a token. sha256, not bcrypt: the same input must give the
   * same output so it can be compared, and bcrypt only reads the first 72
   * bytes. A JWT is long and random, so a fast hash is safe here.
   */
  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
