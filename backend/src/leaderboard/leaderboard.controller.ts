import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { LeaderboardResponseDto } from './dto/leaderboard-entry.dto';
import { LeaderboardQueryDto } from './dto/leaderboard-query.dto';
import { LeaderboardService } from './leaderboard.service';

@ApiTags('leaderboard')
@ApiBearerAuth('access-token')
@Controller('leaderboard')
export class LeaderboardController {
  constructor(private readonly leaderboardService: LeaderboardService) {}

  @Get()
  @ApiOperation({
    summary: 'Sıralama tablosu',
    description:
      'Global, şehir veya arkadaş kapsamında; alan / XP / mesafe / bölge metriğine göre ' +
      've tüm zamanlar / haftalık / aylık periyotta sıralama döner. ' +
      '`me` alanı, kullanıcı listelenen sayfada olmasa bile gerçek sırasını taşır.',
  })
  @ApiOkResponse({ type: LeaderboardResponseDto })
  getLeaderboard(
    @Query() query: LeaderboardQueryDto,
    @CurrentUser('id') viewerId: string,
  ): Promise<LeaderboardResponseDto> {
    return this.leaderboardService.getLeaderboard(query, viewerId);
  }
}
