import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { UserProfileDto } from '../users/dto/user-profile.dto';
import { UsersService } from '../users/users.service';
import { AuthService, type RequestMeta } from './auth.service';
import { AuthTokensDto } from './dto/auth-tokens.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { RegisterDto } from './dto/register.dto';

/** Auth endpoints answer with `{ success: true }` where there is no payload. */
export class AuthSuccessDto {
  success: boolean;
}

/** 10 requests / 60 s on the credential endpoints. */
const CREDENTIAL_THROTTLE = { default: { limit: 10, ttl: 60_000 } };

@ApiTags('auth')
@ApiBearerAuth('access-token')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly usersService: UsersService,
  ) {}

  @Public()
  @Throttle(CREDENTIAL_THROTTLE)
  @Post('register')
  @ApiOperation({ summary: 'Yeni hesap oluşturur ve oturum jetonları döner' })
  @ApiCreatedResponse({ type: AuthTokensDto })
  @ApiConflictResponse({ description: 'E-posta veya kullanıcı adı kullanımda' })
  register(
    @Body() dto: RegisterDto,
    @Req() req: Request,
  ): Promise<AuthTokensDto> {
    return this.authService.register(dto, this.metaOf(req));
  }

  @Public()
  @Throttle(CREDENTIAL_THROTTLE)
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'E-posta veya kullanıcı adı ile giriş yapar' })
  @ApiOkResponse({ type: AuthTokensDto })
  @ApiUnauthorizedResponse({ description: 'Kimlik bilgileri hatalı' })
  @ApiForbiddenResponse({ description: 'Hesap askıya alınmış veya devre dışı' })
  login(@Body() dto: LoginDto, @Req() req: Request): Promise<AuthTokensDto> {
    return this.authService.login(dto, this.metaOf(req));
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Yenileme jetonunu döndürerek yeni bir jeton çifti alır',
  })
  @ApiOkResponse({ type: AuthTokensDto })
  @ApiUnauthorizedResponse({
    description: 'Yenileme jetonu geçersiz, süresi dolmuş veya iptal edilmiş',
  })
  refresh(
    @Body() dto: RefreshTokenDto,
    @Req() req: Request,
  ): Promise<AuthTokensDto> {
    return this.authService.refresh(dto, this.metaOf(req));
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verilen yenileme jetonunu iptal eder' })
  @ApiOkResponse({ type: AuthSuccessDto })
  async logout(
    @CurrentUser('id') userId: string,
    @Body() dto: RefreshTokenDto,
  ): Promise<AuthSuccessDto> {
    await this.authService.logout(userId, dto);
    return { success: true };
  }

  @Get('me')
  @ApiOperation({ summary: 'Oturum açmış kullanıcının profilini döner' })
  @ApiOkResponse({ type: UserProfileDto })
  @ApiUnauthorizedResponse({ description: 'Oturum doğrulanamadı' })
  async me(@CurrentUser('id') userId: string): Promise<UserProfileDto> {
    const user = await this.usersService.findByIdOrFail(userId);
    if (!user.stats) {
      user.stats = await this.usersService.getStats(userId);
    }
    return this.usersService.toProfileDto(user, { includeEmail: true });
  }

  private metaOf(req: Request): RequestMeta {
    // A repeated header arrives as `string[]`. Narrowing on `typeof` rather
    // than `Array.isArray` keeps the result a `string`: the latter's type
    // predicate is `arg is any[]`, which would hand us back an `any`.
    const rawUserAgent: string | string[] | undefined =
      req.headers['user-agent'];
    const userAgent =
      typeof rawUserAgent === 'string' ? rawUserAgent : rawUserAgent?.[0];

    return { userAgent, ip: req.ip };
  }
}
