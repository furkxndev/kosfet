import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { ActivityType, RunStatus } from '../entities/run.entity';

/** Query string of `GET /runs`. */
export class QueryRunsDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: RunStatus, enumName: 'RunStatus' })
  @IsOptional()
  @IsEnum(RunStatus, {
    message:
      'status ACTIVE, COMPLETED, CANCELLED veya REJECTED değerlerinden biri olmalıdır.',
  })
  status?: RunStatus;

  @ApiPropertyOptional({ enum: ActivityType, enumName: 'ActivityType' })
  @IsOptional()
  @IsEnum(ActivityType, { message: 'activityType RUN veya WALK olmalıdır.' })
  activityType?: ActivityType;
}
