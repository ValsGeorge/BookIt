import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthGuard } from '@nestjs/passport';
import type { CookieOptions, Request, Response } from 'express';
import type { Env } from '../config/env.js';
import { AuthService } from './auth.service.js';
import { RegisterDto } from './dto/register.dto.js';
import { LoginDto } from './dto/login.dto.js';
import type { ValidatedUser } from './strategies/jwt-access.strategy.js';
import type { ValidatedRefreshUser } from './strategies/jwt-refresh.strategy.js';

/** Name of the httpOnly cookie that holds the refresh token. */
const REFRESH_COOKIE = 'refresh_token';

/**
 * Auth routes.
 *
 * The access token is returned in the JSON body; the client sends it back as
 * `Authorization: Bearer <token>`. The refresh token is only ever set as an
 * httpOnly cookie scoped to `/auth`, so page scripts can't read it and the
 * browser sends it only to these routes.
 */
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** Creates an account. Does not sign the user in. */
  @Post('register')
  register(@Body() body: RegisterDto) {
    return this.authService.register(body);
  }

  /** Checks credentials, sets the refresh cookie and returns an access token. */
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() body: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ accessToken: string }> {
    const { accessToken, refreshToken } = await this.authService.login(body);
    this.setRefreshCookie(res, refreshToken);
    return { accessToken };
  }

  /**
   * Swaps the refresh cookie for a new access token and a new refresh cookie.
   * The `jwt-refresh` guard reads and verifies the cookie first.
   */
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthGuard('jwt-refresh'))
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ accessToken: string }> {
    const { id, jti, token } = req.user as ValidatedRefreshUser;
    const { accessToken, refreshToken } = await this.authService.refresh(
      id,
      jti,
      token,
    );
    this.setRefreshCookie(res, refreshToken);
    return { accessToken };
  }

  /** Revokes this device's refresh token and clears the cookie. */
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(AuthGuard('jwt-refresh'))
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    const { id, jti } = req.user as ValidatedRefreshUser;
    await this.authService.logout(id, jti);
    res.clearCookie(REFRESH_COOKIE, this.refreshCookieOptions());
  }

  /** Returns the signed-in user. Useful to test an access token. */
  @Get('me')
  @UseGuards(AuthGuard('jwt'))
  me(@Req() req: Request): ValidatedUser {
    return req.user as ValidatedUser;
  }

  private setRefreshCookie(res: Response, token: string): void {
    res.cookie(REFRESH_COOKIE, token, {
      ...this.refreshCookieOptions(),
      maxAge: this.config.get('JWT_REFRESH_EXPIRATION', { infer: true }) * 1000,
    });
  }

  /** Shared by set and clear: the browser only clears a cookie whose path etc. match. */
  private refreshCookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      path: '/auth',
    };
  }
}
