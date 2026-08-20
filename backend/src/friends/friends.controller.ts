import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { FriendDto } from './dto/friend.dto';
import {
  FriendRequestDto,
  ListFriendRequestsQueryDto,
} from './dto/friend-request.dto';
import { RespondFriendRequestDto } from './dto/respond-friend-request.dto';
import { SendFriendRequestDto } from './dto/send-friend-request.dto';
import { FriendsService } from './friends.service';

@ApiTags('friends')
@ApiBearerAuth('access-token')
@Controller('friends')
export class FriendsController {
  constructor(private readonly friendsService: FriendsService) {}

  @Get()
  @ApiOperation({
    summary: 'Arkadaş listesi',
    description:
      'Kabul edilmiş arkadaşlıkları, sahip olunan alana göre azalan sırada döner.',
  })
  @ApiOkResponse({ type: FriendDto, isArray: true })
  listFriends(@CurrentUser('id') userId: string): Promise<FriendDto[]> {
    return this.friendsService.listFriends(userId);
  }

  // Declared before `:userId` so the static segment always wins the route match.
  @Get('requests')
  @ApiOperation({
    summary: 'Bekleyen arkadaşlık istekleri',
    description: 'Gelen (`incoming`) veya gönderilen (`outgoing`) istekler.',
  })
  @ApiOkResponse({ type: FriendRequestDto, isArray: true })
  listRequests(
    @CurrentUser('id') userId: string,
    @Query() query: ListFriendRequestsQueryDto,
  ): Promise<FriendRequestDto[]> {
    return this.friendsService.listRequests(userId, query.direction);
  }

  @Post('requests')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Arkadaşlık isteği gönder',
    description:
      'Hedef kullanıcı `userId` veya `username` ile belirtilir (yalnızca biri). ' +
      'Karşı taraf sana daha önce istek gönderdiyse istek otomatik kabul edilir.',
  })
  @ApiCreatedResponse({ type: FriendRequestDto })
  @ApiNotFoundResponse({ description: 'Kullanıcı bulunamadı.' })
  @ApiConflictResponse({
    description: 'Zaten arkadaşsınız veya istek beklemede.',
  })
  @ApiForbiddenResponse({ description: 'Engellenmiş kullanıcı.' })
  sendRequest(
    @CurrentUser('id') userId: string,
    @Body() dto: SendFriendRequestDto,
  ): Promise<FriendRequestDto> {
    return this.friendsService.sendRequest(userId, dto);
  }

  @Patch('requests/:id')
  @ApiOperation({
    summary: 'Arkadaşlık isteğini yanıtla',
    description:
      '`accept` / `decline` yalnızca isteğin alıcısı tarafından, `block` iki taraftan biri tarafından kullanılabilir.',
  })
  @ApiParam({
    name: 'id',
    format: 'uuid',
    description: 'Arkadaşlık isteği kimliği',
  })
  @ApiOkResponse({ type: FriendRequestDto })
  @ApiNotFoundResponse({ description: 'Arkadaşlık isteği bulunamadı.' })
  @ApiForbiddenResponse({ description: 'Bu isteğe yanıt verme yetkin yok.' })
  respondToRequest(
    @CurrentUser('id') userId: string,
    @Param('id', new ParseUUIDPipe({ version: '4' })) requestId: string,
    @Body() dto: RespondFriendRequestDto,
  ): Promise<FriendRequestDto> {
    return this.friendsService.respondToRequest(userId, requestId, dto);
  }

  @Delete(':userId')
  @ApiOperation({
    summary: 'Arkadaşlıktan çıkar',
    description: 'İki yönden hangisi kayıtlıysa o arkadaşlık satırını siler.',
  })
  @ApiParam({
    name: 'userId',
    format: 'uuid',
    description: 'Çıkarılacak arkadaşın kimliği',
  })
  @ApiOkResponse({
    schema: {
      type: 'object',
      properties: { success: { type: 'boolean', example: true } },
      required: ['success'],
    },
  })
  @ApiNotFoundResponse({ description: 'Bu kullanıcı arkadaş listende değil.' })
  async removeFriend(
    @CurrentUser('id') userId: string,
    @Param('userId', new ParseUUIDPipe({ version: '4' })) otherUserId: string,
  ): Promise<{ success: boolean }> {
    await this.friendsService.removeFriend(userId, otherUserId);
    return { success: true };
  }
}
