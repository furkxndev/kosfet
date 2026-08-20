import { Module } from '@nestjs/common';
import { AntiCheatService } from './anticheat.service';
import { AccuracyCheckService } from './services/accuracy-check.service';
import { SpeedCheckService } from './services/speed-check.service';
import { TeleportCheckService } from './services/teleport-check.service';
import { TRACK_CHECKS, TrackCheck } from './services/track-check.interface';

/**
 * GPS fraud detection.
 *
 * The detection strategies are collected into a single `TrackCheck[]` provider
 * so `AntiCheatService` never names them individually: adding a rule means
 * adding a provider here, not editing the analyzer.
 *
 * `AppConfigService` is global, so no imports are required.
 */
@Module({
  providers: [
    AccuracyCheckService,
    SpeedCheckService,
    TeleportCheckService,
    {
      provide: TRACK_CHECKS,
      useFactory: (
        accuracy: AccuracyCheckService,
        speed: SpeedCheckService,
        teleport: TeleportCheckService,
      ): TrackCheck[] => [accuracy, speed, teleport],
      inject: [AccuracyCheckService, SpeedCheckService, TeleportCheckService],
    },
    AntiCheatService,
  ],
  exports: [AntiCheatService],
})
export class AntiCheatModule {}
