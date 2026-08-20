import { Injectable } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import { AppConfigService } from '../config/config.service';

/** Lightweight build/runtime banner served at `GET /health/info`. */
export class HealthInfoDto {
  @ApiProperty({ example: 'Koşfet API' })
  name: string;

  @ApiProperty({ example: '1.0.0' })
  version: string;

  @ApiProperty({ example: 1284, description: 'Process uptime in seconds' })
  uptimeS: number;

  @ApiProperty({ example: 'development' })
  environment: string;
}

const DEFAULT_VERSION = '1.0.0';

@Injectable()
export class HealthService {
  constructor(private readonly config: AppConfigService) {}

  /**
   * Non-sensitive service identity. Deliberately excludes anything that could
   * leak configuration (hosts, secrets, database names).
   */
  getInfo(): HealthInfoDto {
    return {
      name: 'Koşfet API',
      version: process.env.npm_package_version ?? DEFAULT_VERSION,
      uptimeS: Math.floor(process.uptime()),
      environment: this.config.app.nodeEnv,
    };
  }
}
