import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  createRemoteJWKSet,
  jwtVerify,
  type JWTPayload,
} from 'jose';

import type { AuthUser } from './auth-user';
import type { Env } from '../config/env.schema';

type RequestWithUser = {
  headers: { authorization?: string };
  user?: AuthUser;
};

@Injectable()
export class AuthGuard implements CanActivate {
  private jwks: ReturnType<typeof createRemoteJWKSet> | null = null;

  constructor(private readonly config: ConfigService<Env, true>) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const header = request.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing Bearer token');
    }

    const token = header.slice('Bearer '.length).trim();
    if (token.length === 0) {
      throw new UnauthorizedException('Empty Bearer token');
    }

    const payload = await this.verifyToken(token);
    const sub = payload.sub;
    if (typeof sub !== 'string' || sub.length === 0) {
      throw new UnauthorizedException('Token missing sub');
    }

    request.user = { id: sub, accessToken: token };
    return true;
  }

  private async verifyToken(token: string): Promise<JWTPayload> {
    const supabaseUrl = this.config.get('SUPABASE_URL', { infer: true });
    const jwtSecret = this.config.get('SUPABASE_JWT_SECRET', { infer: true });

    try {
      if (!this.jwks) {
        this.jwks = createRemoteJWKSet(
          new URL(`${supabaseUrl}/auth/v1/.well-known/jwks.json`),
        );
      }
      const { payload } = await jwtVerify(token, this.jwks, {
        audience: 'authenticated',
      });
      return payload;
    } catch (jwksError) {
      if (jwtSecret !== undefined && jwtSecret.length > 0) {
        const secret = new TextEncoder().encode(jwtSecret);
        const { payload } = await jwtVerify(token, secret, {
          audience: 'authenticated',
        });
        return payload;
      }
      throw new UnauthorizedException(
        jwksError instanceof Error ? jwksError.message : 'Invalid token',
      );
    }
  }
}
