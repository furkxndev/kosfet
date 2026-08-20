import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import {
  RecentCapturesQueryDto,
  TerritoryBboxQueryDto,
} from './dto/territory-bbox-query.dto';
import {
  TerritoryCaptureDto,
  TerritoryFeatureCollectionDto,
  TerritorySummaryDto,
} from './dto/territory-feature.dto';
import { TerritoriesService } from './territories.service';

@ApiTags('territories')
@ApiBearerAuth('access-token')
@Controller('territories')
export class TerritoriesController {
  constructor(private readonly territoriesService: TerritoriesService) {}

  @Get()
  @ApiOperation({
    summary: 'Haritadaki bölgeler',
    description:
      'Görünür alandaki (bounding box) fethedilmiş H3 hücrelerini döndürür. ' +
      'Hexagon köşeleri gönderilmez; istemci `cellToBoundary` ile kendisi üretir.',
  })
  @ApiOkResponse({ type: TerritoryFeatureCollectionDto })
  findInBoundingBox(
    @Query() query: TerritoryBboxQueryDto,
    @CurrentUser('id') viewerId: string,
  ): Promise<TerritoryFeatureCollectionDto> {
    return this.territoriesService.findInBoundingBox(query, viewerId);
  }

  @Get('me/summary')
  @ApiOperation({ summary: 'Kendi bölge özetim' })
  @ApiOkResponse({ type: TerritorySummaryDto })
  getMySummary(
    @CurrentUser('id') userId: string,
  ): Promise<TerritorySummaryDto> {
    return this.territoriesService.getSummary(userId);
  }

  @Get('captures/recent')
  @ApiOperation({
    summary: 'Son fetih akışı',
    description:
      'En son el değiştiren bölgeler. Kullanıcıyı ve arkadaşlarını ilgilendiren olaylar öne alınır.',
  })
  @ApiOkResponse({ type: TerritoryCaptureDto, isArray: true })
  getRecentCaptures(
    @Query() query: RecentCapturesQueryDto,
    @CurrentUser('id') viewerId: string,
  ): Promise<TerritoryCaptureDto[]> {
    return this.territoriesService.recentCaptures(query.limit, viewerId);
  }

  @Get('users/:userId/summary')
  @ApiOperation({ summary: 'Başka bir kullanıcının bölge özeti' })
  @ApiParam({ name: 'userId', format: 'uuid' })
  @ApiOkResponse({ type: TerritorySummaryDto })
  getUserSummary(
    @Param('userId', new ParseUUIDPipe({ version: '4' })) userId: string,
  ): Promise<TerritorySummaryDto> {
    return this.territoriesService.getSummary(userId);
  }
}
