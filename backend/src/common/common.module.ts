import { Module } from '@nestjs/common';

/**
 * Placeholder module for the shared layer.
 *
 * Everything under `common/` is intentionally stateless — plain functions,
 * types, decorators and pipes — so there is nothing to provide or export.
 * The module exists only so feature modules can `imports: [CommonModule]`
 * without breaking should shared providers be introduced later.
 */
@Module({})
export class CommonModule {}
