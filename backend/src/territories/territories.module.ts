import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Friendship } from '../friends/entities/friendship.entity';
import { User } from '../users/entities/user.entity';
import { TerritoryCapture } from './entities/territory-capture.entity';
import { TerritoryCell } from './entities/territory-cell.entity';
import { H3TerritoryService } from './services/h3-territory.service';
import { TerritoriesController } from './territories.controller';
import { TerritoriesService } from './territories.service';

/**
 * Registers the entities it reads directly (User, Friendship) instead of
 * importing UsersModule / FriendsModule — RunsModule already depends on this
 * module, so pulling feature modules in here would create cycles.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      TerritoryCell,
      TerritoryCapture,
      User,
      Friendship,
    ]),
  ],
  controllers: [TerritoriesController],
  providers: [TerritoriesService, H3TerritoryService],
  exports: [TerritoriesService, H3TerritoryService, TypeOrmModule],
})
export class TerritoriesModule {}
