import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AntiCheatModule } from '../anticheat/anticheat.module';
import { LeaderboardModule } from '../leaderboard/leaderboard.module';
import { TerritoriesModule } from '../territories/territories.module';
import { UsersModule } from '../users/users.module';
import { Run } from './entities/run.entity';
import { RunTrackPoint } from './entities/run-track-point.entity';
import { RunsController } from './runs.controller';
import { RunsService } from './runs.service';
import { RunMetricsService } from './services/run-metrics.service';

/**
 * Run lifecycle module. It is the top of the feature dependency graph —
 * nothing else may import `RunsModule`, which keeps the graph acyclic.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([Run, RunTrackPoint]),
    UsersModule,
    AntiCheatModule,
    TerritoriesModule,
    LeaderboardModule,
  ],
  controllers: [RunsController],
  providers: [RunsService, RunMetricsService],
  exports: [RunsService],
})
export class RunsModule {}
