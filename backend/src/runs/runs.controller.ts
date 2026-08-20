import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { PaginatedDto } from '../common/dto/pagination.dto';
import { AppendTrackDto } from './dto/append-track.dto';
import { FinishRunDto } from './dto/finish-run.dto';
import { QueryRunsDto } from './dto/query-runs.dto';
import {
  RunActionResultDto,
  RunListItemDto,
  RunSummaryDto,
  StartRunResponseDto,
  TrackAckDto,
} from './dto/run-summary.dto';
import { StartRunDto } from './dto/start-run.dto';
import { RunsService } from './runs.service';

@ApiTags('runs')
@ApiBearerAuth('access-token')
@Controller('runs')
export class RunsController {
  constructor(private readonly runsService: RunsService) {}

  @Post('start')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Yeni koşu başlat',
    description:
      'Kullanıcı için ACTIVE bir koşu açar. Aynı anda yalnızca bir aktif koşu olabilir.',
  })
  @ApiOkResponse({ type: StartRunResponseDto })
  @ApiConflictResponse({ description: 'Zaten devam eden bir koşu var.' })
  start(
    @CurrentUser('id') userId: string,
    @Body() dto: StartRunDto,
  ): Promise<StartRunResponseDto> {
    return this.runsService.start(userId, dto);
  }

  @Get()
  @ApiOperation({
    summary: 'Koşu geçmişi',
    description: 'Sayfalanmış koşu listesi, en yeniden eskiye.',
  })
  @ApiOkResponse({
    description: 'Sayfalanmış RunListItemDto listesi',
    type: PaginatedDto,
  })
  list(
    @CurrentUser('id') userId: string,
    @Query() query: QueryRunsDto,
  ): Promise<PaginatedDto<RunListItemDto>> {
    return this.runsService.list(userId, query);
  }

  /** Declared before `GET /runs/:id` so "active" is never parsed as a UUID. */
  @Get('active')
  @ApiOperation({
    summary: 'Aktif koşu',
    description: 'Devam eden koşuyu döner, yoksa null.',
  })
  @ApiOkResponse({
    type: RunSummaryDto,
    description: 'Aktif koşu özeti veya null',
  })
  getActive(@CurrentUser('id') userId: string): Promise<RunSummaryDto | null> {
    return this.runsService.getActive(userId);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Koşu detayı',
    description: 'Kayıtlı satırdan yeniden oluşturulmuş koşu özeti.',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: RunSummaryDto })
  @ApiNotFoundResponse({ description: 'Koşu bulunamadı.' })
  getById(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<RunSummaryDto> {
    return this.runsService.getById(userId, id);
  }

  @Post(':id/track')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Konum paketi yükle',
    description:
      'Aktif koşuya GPS örnekleri ekler. Aynı seq tekrar gönderilirse yok sayılır.',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: TrackAckDto })
  @ApiNotFoundResponse({ description: 'Koşu bulunamadı.' })
  @ApiConflictResponse({ description: 'Bu koşu artık aktif değil.' })
  appendTrack(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AppendTrackDto,
  ): Promise<TrackAckDto> {
    return this.runsService.appendTrack(userId, id, dto);
  }

  @Post(':id/finish')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Koşuyu bitir',
    description:
      'Hile kontrolü, H3 bölge fethi, XP ve sıralama güncellemelerini tek işlemde uygular.',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: RunSummaryDto })
  @ApiNotFoundResponse({ description: 'Koşu bulunamadı.' })
  @ApiConflictResponse({ description: 'Bu koşu artık aktif değil.' })
  finish(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: FinishRunDto,
  ): Promise<RunSummaryDto> {
    return this.runsService.finish(userId, id, dto);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Koşuyu iptal et',
    description: 'Aktif koşuyu iptal eder ve kayıtlı konum noktalarını siler.',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: RunActionResultDto })
  @ApiNotFoundResponse({ description: 'Koşu bulunamadı.' })
  @ApiConflictResponse({ description: 'Bu koşu artık aktif değil.' })
  cancel(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<RunActionResultDto> {
    return this.runsService.cancel(userId, id);
  }
}
