import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { CurrentUser } from '../common/decorators/current-user.decorator';
import { DeleteAccountDto } from './dto/delete-account.dto';
import { SearchUsersDto } from './dto/search-users.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UserProfileDto } from './dto/user-profile.dto';
import { UsersService } from './users.service';

@ApiTags('users')
@ApiBearerAuth('access-token')
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  @ApiOperation({
    summary: 'Kendi profilini getir',
    description:
      'Oturum açmış kullanıcının profilini ve istatistiklerini döner.',
  })
  @ApiOkResponse({ type: UserProfileDto })
  @ApiNotFoundResponse({ description: 'Kullanıcı bulunamadı.' })
  async getMe(@CurrentUser('id') userId: string): Promise<UserProfileDto> {
    const user = await this.usersService.findByIdOrFail(userId);
    return this.usersService.toProfileDto(user, { includeEmail: true });
  }

  @Patch('me')
  @ApiOperation({
    summary: 'Profili güncelle',
    description:
      'Görünen ad, biyografi, şehir, ülke, avatar ve bölge rengini günceller.',
  })
  @ApiOkResponse({ type: UserProfileDto })
  @ApiNotFoundResponse({ description: 'Kullanıcı bulunamadı.' })
  async updateMe(
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateProfileDto,
  ): Promise<UserProfileDto> {
    const user = await this.usersService.updateProfile(userId, dto);
    return this.usersService.toProfileDto(user, { includeEmail: true });
  }

  @Delete('me')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Hesabı kalıcı olarak sil',
    description:
      'Hesabı ve ona bağlı tüm verileri (koşular, bölgeler, arkadaşlıklar, ' +
      'istatistikler, oturumlar) geri alınamaz biçimde siler. Doğrulama için ' +
      'mevcut şifre gereklidir.',
  })
  @ApiNoContentResponse({ description: 'Hesap silindi.' })
  @ApiUnauthorizedResponse({ description: 'Şifre hatalı.' })
  @ApiNotFoundResponse({ description: 'Kullanıcı bulunamadı.' })
  async deleteMe(
    @CurrentUser('id') userId: string,
    @Body() dto: DeleteAccountDto,
  ): Promise<void> {
    await this.usersService.deleteAccount(userId, dto.password);
  }

  @Get('search')
  @ApiOperation({
    summary: 'Kullanıcı ara',
    description:
      'Kullanıcı adı veya görünen ada göre arama yapar; sonuçlar sahip olunan alana göre sıralanır.',
  })
  @ApiOkResponse({ type: UserProfileDto, isArray: true })
  async search(
    @Query() query: SearchUsersDto,
    @CurrentUser('id') userId: string,
  ): Promise<UserProfileDto[]> {
    const users = await this.usersService.searchUsers(
      query.q,
      query.limit,
      userId,
    );
    return users.map((user) => this.usersService.toProfileDto(user));
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Kullanıcı profilini getir',
    description: 'Başka bir kullanıcının herkese açık profilini döner.',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: UserProfileDto })
  @ApiNotFoundResponse({ description: 'Kullanıcı bulunamadı.' })
  async getById(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<UserProfileDto> {
    const user = await this.usersService.findById(id);
    if (!user) {
      throw new NotFoundException('Kullanıcı bulunamadı.');
    }
    return this.usersService.toProfileDto(user);
  }
}
