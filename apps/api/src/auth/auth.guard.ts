import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  createRemoteJWKSet,
  decodeJwt,
  decodeProtectedHeader,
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
  private readonly sessionCache = new Map<string, { sub: string; exp: number }>();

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
    const alg = this.tokenAlg(token);
    // User sessions on this project are still HMAC (HS256). The public JWKS
    // only publishes the ES256 key, and jose will not resolve an HMAC alg
    // from a key set — that is the "Unsupported alg" 401.
    if (alg === 'HS256') {
      return this.verifyHs256(token);
    }
    return this.verifyWithJwks(token);
  }

  private tokenAlg(token: string): string | undefined {
    try {
      return decodeProtectedHeader(token).alg;
    } catch {
      throw new UnauthorizedException('Invalid token');
    }
  }

  private async verifyHs256(token: string): Promise<JWTPayload> {
    const jwtSecret = this.config.get('SUPABASE_JWT_SECRET', { infer: true });
    if (jwtSecret !== undefined && jwtSecret.length > 0) {
      try {
        const { payload } = await jwtVerify(
          token,
          new TextEncoder().encode(jwtSecret),
          { audience: 'authenticated' },
        );
        return payload;
      } catch {
        throw new UnauthorizedException('Invalid token');
      }
    }
    return this.verifyWithAuthServer(token);
  }

  private async verifyWithJwks(token: string): Promise<JWTPayload> {
    const supabaseUrl = this.config.get('SUPABASE_URL', { infer: true });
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
    } catch {
      throw new UnauthorizedException('Invalid token');
    }
  }

  /** Validates an HS256 session when the legacy JWT secret is not configured. */
  private async verifyWithAuthServer(token: string): Promise<JWTPayload> {
    const now = Math.floor(Date.now() / 1000);
    const cached = this.sessionCache.get(token);
    if (cached && cached.exp > now + 15) {
      return { sub: cached.sub, aud: 'authenticated' };
    }

    const supabaseUrl = this.config.get('SUPABASE_URL', { infer: true });
    const apiKey = this.config.get('SUPABASE_SECRET_KEY', { infer: true });
    let response: Response;
    try {
      response = await fetch(`${supabaseUrl}/auth/v1/user`, {
        headers: {
          Authorization: `Bearer ${token}`,
          apikey: apiKey,
        },
      });
    } catch {
      throw new UnauthorizedException('Invalid token');
    }
    if (!response.ok) {
      throw new UnauthorizedException('Invalid token');
    }

    const user = (await response.json()) as { id?: unknown };
    if (typeof user.id !== 'string' || user.id.length === 0) {
      throw new UnauthorizedException('Invalid token');
    }

    const exp = this.tokenExp(token) ?? now + 60;
    if (this.sessionCache.size > 200) {
      this.sessionCache.clear();
    }
    this.sessionCache.set(token, { sub: user.id, exp });
    return { sub: user.id, aud: 'authenticated' };
  }

  private tokenExp(token: string): number | undefined {
    try {
      const exp = decodeJwt(token).exp;
      return typeof exp === 'number' ? exp : undefined;
    } catch {
      return undefined;
    }
  }
}
