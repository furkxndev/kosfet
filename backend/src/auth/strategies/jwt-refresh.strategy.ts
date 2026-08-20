import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import type { Request } from 'express';
import {
  ExtractJwt,
  Strategy,
  type StrategyOptionsWithRequest,
} from 'passport-jwt';
import type { AuthUser } from '../../common/types/auth-user.type';
import { AppConfigService } from '../../config/config.service';
import { UsersService } from '../../users/users.service';

/** Claims carried by a refresh token. `jti` identifies the stored row. */
export interface JwtRefreshPayload {
  sub: string;
  jti: string;
  iat?: number;
  exp?: number;
}

/** Principal produced by the `jwt-refresh` strategy. */
export interface RefreshAuthUser extends AuthUser {
  refreshToken: string;
}

@Injectable()
export class JwtRefreshStrategy extends PassportStrategy(
  Strategy,
  'jwt-refresh',
) {
  constructor(
    private readonly config: AppConfigService,
    private readonly usersService: UsersService,
  ) {
    const options: StrategyOptionsWithRequest = {
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.jwt.refreshSecret,
      passReqToCallback: true,
    };
    super(options);
  }

  async validate(
    req: Request,
    payload: JwtRefreshPayload,
  ): Promise<RefreshAuthUser> {
    const header = req.headers?.authorization ?? '';
    const refreshToken = header.startsWith('Bearer ')
      ? header.slice('Bearer '.length).trim()
      : '';

    if (!refreshToken) {
      throw new UnauthorizedException('Yenileme jetonu bulunamadı');
    }
    if (!payload?.sub) {
      throw new UnauthorizedException('Geçersiz yenileme jetonu');
    }

    const user = await this.usersService.findById(payload.sub);

    if (!user) {
      throw new UnauthorizedException('Kullanıcı bulunamadı');
    }
    if (user.isBanned) {
      throw new ForbiddenException('Hesabınız askıya alınmıştır');
    }
    if (!user.isActive) {
      throw new UnauthorizedException('Hesabınız devre dışı bırakılmıştır');
    }

    return {
      id: user.id,
      email: user.email,
      username: user.username,
      refreshToken,
    };
  }
}
