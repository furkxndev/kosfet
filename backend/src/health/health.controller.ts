import { Controller, Get } from '@nestjs/common';
import {
  HealthCheck,
  HealthCheckResult,
  HealthCheckService,
  MemoryHealthIndicator,
  TypeOrmHealthIndicator,
} from '@nestjs/terminus';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { HealthInfoDto, HealthService } from './health.service';

/** Heap ceiling above which the process is reported unhealthy (300 MB). */
const HEAP_LIMIT_BYTES = 300 * 1024 * 1024;

/** Database ping timeout in milliseconds. */
const DB_PING_TIMEOUT_MS = 3000;

@ApiTags('health')
@Public()
@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly db: TypeOrmHealthIndicator,
    private readonly memory: MemoryHealthIndicator,
    private readonly healthService: HealthService,
  ) {}

  @Get()
  @Public()
  @HealthCheck()
  @ApiOperation({
    summary: 'Servis sağlık kontrolü',
    description:
      'Veritabanı bağlantısını ve heap kullanımını denetler. ' +
      'Herhangi bir gösterge başarısız olursa 503 döner.',
  })
  @ApiOkResponse({ description: 'Tüm göstergeler sağlıklı' })
  check(): Promise<HealthCheckResult> {
    return this.health.check([
      () => this.db.pingCheck('db', { timeout: DB_PING_TIMEOUT_MS }),
      () => this.memory.checkHeap('memory_heap', HEAP_LIMIT_BYTES),
    ]);
  }

  @Get('info')
  @Public()
  @ApiOperation({
    summary: 'Servis bilgisi',
    description: 'Uygulama adı, sürümü, çalışma süresi ve ortamı.',
  })
  @ApiOkResponse({ type: HealthInfoDto })
  info(): HealthInfoDto {
    return this.healthService.getInfo();
  }
}
