import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy, type StrategyOptions } from 'passport-jwt';
import type { AuthUser } from '../../common/types/auth-user.type';
import { AppConfigService } from '../../config/config.service';
import { UsersService } from '../../users/users.service';

/** Claims carried by an access token. */
export interface JwtAccessPayload {
  sub: string;
  email: string;
  username: string;
  iat?: number;
  exp?: number;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    private readonly config: AppConfigService,
    private readonly usersService: UsersService,
  ) {
    const options: StrategyOptions = {
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.jwt.accessSecret,
    };
    super(options);
  }

  async validate(payload: JwtAccessPayload): Promise<AuthUser> {
    if (!payload?.sub) {
      throw new UnauthorizedException('Geçersiz erişim jetonu');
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
    };
  }
}
