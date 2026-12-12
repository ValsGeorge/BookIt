import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy } from 'passport-jwt';
import type { Request } from 'express';
import type { Env } from '../../config/env.js';

interface JwtRefreshPayload {
  sub: string;
  jti: string;
}

export interface ValidatedRefreshUser {
  id: string;
  jti: string;
  token: string;
}

@Injectable()
export class JwtRefreshStrategy extends PassportStrategy(
  Strategy,
  'jwt-refresh',
) {
  constructor(config: ConfigService<Env, true>) {
    super({
      jwtFromRequest: (req: Request) => req.cookies?.refresh_token ?? null,
      secretOrKey: config.get('JWT_REFRESH_SECRET', { infer: true }),
      passReqToCallback: true,
    });
  }

  validate(req: Request, payload: JwtRefreshPayload): ValidatedRefreshUser {
    return {
      id: payload.sub,
      jti: payload.jti,
      token: req.cookies.refresh_token,
    };
  }
}
