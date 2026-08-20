import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export const DEFAULT_PAGE = 1;
export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 100;

/**
 * Reusable `?page=&limit=` query object.
 * Always combine with a global ValidationPipe configured with `transform: true`.
 */
export class PaginationQueryDto {
  @ApiPropertyOptional({ minimum: 1, default: DEFAULT_PAGE, example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = DEFAULT_PAGE;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: MAX_LIMIT,
    default: DEFAULT_LIMIT,
    example: 20,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_LIMIT)
  limit: number = DEFAULT_LIMIT;

  /** Offset for `QueryBuilder.skip()` / `findAndCount({ skip })`. */
  get skip(): number {
    const page = this.page && this.page > 0 ? this.page : DEFAULT_PAGE;
    const limit = this.limit && this.limit > 0 ? this.limit : DEFAULT_LIMIT;
    return (page - 1) * limit;
  }

  /** Alias kept for readability at call sites. */
  get take(): number {
    return this.limit && this.limit > 0 ? this.limit : DEFAULT_LIMIT;
  }
}

/** Uniform envelope for every paginated collection response. */
export class PaginatedDto<T> {
  @ApiProperty({ isArray: true, description: 'Page items' })
  items: T[];

  @ApiProperty({ example: 137, description: 'Total matching rows' })
  total: number;

  @ApiProperty({ example: 1 })
  page: number;

  @ApiProperty({ example: 20 })
  limit: number;

  @ApiProperty({ example: 7 })
  totalPages: number;

  static of<T>(
    items: T[],
    total: number,
    page: number = DEFAULT_PAGE,
    limit: number = DEFAULT_LIMIT,
  ): PaginatedDto<T> {
    const safeLimit = limit > 0 ? limit : DEFAULT_LIMIT;
    const dto = new PaginatedDto<T>();
    dto.items = items;
    dto.total = total;
    dto.page = page > 0 ? page : DEFAULT_PAGE;
    dto.limit = safeLimit;
    dto.totalPages = total > 0 ? Math.ceil(total / safeLimit) : 0;
    return dto;
  }
}
